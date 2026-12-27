package vn.hotel.hotel.service.impl;

import static vn.hotel.shared.Guard.require;
import static vn.hotel.shared.Guard.staff;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.*;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.hotel.hotel.dto.request.*;
import vn.hotel.hotel.dto.response.RoomResponse;
import vn.hotel.hotel.entity.Room;
import vn.hotel.hotel.entity.RoomType;
import vn.hotel.hotel.enums.RoomStatus;
import vn.hotel.hotel.mapper.RoomMapper;
import vn.hotel.hotel.messaging.RoomUsageCheck;
import vn.hotel.hotel.repository.RoomRepository;
import vn.hotel.hotel.repository.RoomTypeRepository;
import vn.hotel.hotel.service.RoomService;
import vn.hotel.hotel.specification.RoomSpecification;
import vn.hotel.shared.AnalyticsRange;
import vn.hotel.shared.dto.response.PageResponse;
import vn.hotel.shared.exception.*;

@Service
@Transactional
@RequiredArgsConstructor
public class RoomServiceImpl implements RoomService {
  private static final Map<String, String> SORT_FIELDS =
      Map.of(
          "id", "id",
          "roomNumber", "roomNumber",
          "floor", "floor",
          "roomType", "roomType.name",
          "pricePerNight", "roomType.pricePerNight",
          "capacity", "roomType.capacity",
          "status", "status",
          "createdAt", "createdAt",
          "updatedAt", "updatedAt");
  private static final Set<RoomStatus> DESK_STATES = Set.of(RoomStatus.ACTIVE, RoomStatus.CLEANING);
  private final RoomRepository rooms;
  private final RoomTypeRepository types;
  private final RoomMapper mapper;
  private final RoomUsageCheck usage;

  private boolean admin(Jwt user) {
    return user != null && "ADMIN".equals(user.getClaimAsString("role"));
  }

  @Override
  @Transactional(readOnly = true)
  public PageResponse<RoomResponse> list(Jwt user, RoomFilterRequest filter) {
    var spec = RoomSpecification.matching(filter, user != null && staff(user));
    Pageable page = RoomPages.pageable(filter, SORT_FIELDS);
    return RoomPages.response(rooms.findAll(spec, page).map(mapper::toResponse));
  }

  @Override
  @Transactional(readOnly = true)
  public RoomResponse detail(Jwt user, Long id) {
    return rooms
        .findByIdAndDeletedFalse(id)
        .filter(r -> r.getStatus() == RoomStatus.ACTIVE || (user != null && staff(user)))
        .map(mapper::toResponse)
        .orElseThrow(this::missing);
  }

  private ResourceNotFoundException missing() {
    return new ResourceNotFoundException("Không tìm thấy phòng");
  }

  private Room forUpdate(Long id) {
    return rooms.findLockedByIdAndDeletedFalse(id).orElseThrow(this::missing);
  }

  @Override
  public RoomResponse create(Jwt user, RoomCreateRequest request) {
    require(admin(user));
    if (rooms.existsByRoomNumber(request.roomNumber()))
      throw new DuplicateResourceException("Số phòng đã tồn tại");
    Room room = mapper.toEntity(request);
    room.setRoomType(findType(request.roomType()));
    rooms.recordCapacity(AnalyticsRange.today(), 1);
    return mapper.toResponse(rooms.saveAndFlush(room));
  }

  private RoomType findType(String name) {
    return types.findByNameAndDeletedFalse(name)
        .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy loại phòng"));
  }

  @Override
  public RoomResponse update(Jwt user, Long id, RoomUpdateRequest request) {
    require(admin(user));
    Room room = forUpdate(id);
    if (rooms.existsByRoomNumberAndIdNot(request.roomNumber(), id))
      throw new DuplicateResourceException("Số phòng đã tồn tại");
    room.setRoomType(findType(request.roomType()));
    mapper.update(request, room);
    rooms.flush();
    return mapper.toResponse(room);
  }

  @Override
  public RoomResponse changeStatus(Jwt user, Long id, RoomStatusRequest request) {
    require(staff(user));
    Room room = forUpdate(id);
    require(
        admin(user)
            || (DESK_STATES.contains(room.getStatus())
                && (DESK_STATES.contains(request.status()) || request.status() == RoomStatus.MAINTENANCE))
            || (room.getStatus() == RoomStatus.MAINTENANCE && request.status() == RoomStatus.CLEANING));
    if (room.getStatus() == request.status())
      throw new BusinessException("Phòng đã ở trạng thái này");
    if (request.expectedUpdatedAt() != null && !request.expectedUpdatedAt().equals(room.getUpdatedAt()))
      throw new BusinessException("Thông tin phòng đã thay đổi, vui lòng tải lại");
    usage.requireVacant(id);
    return applyStatus(room, request.status());
  }

  @Override
  public void requestCleaning(Long id, String bookingId) {
    Room room = forUpdate(id);
    var previous = rooms.cleaningRoom(bookingId);
    if (previous.isPresent()) {
      if (!previous.get().equals(id)) throw new BusinessException("Đơn đã yêu cầu dọn phòng khác");
      return;
    }
    rooms.recordCleaning(bookingId, id);
    if (room.getStatus() == RoomStatus.ACTIVE) applyStatus(room, RoomStatus.CLEANING);
  }

  private RoomResponse applyStatus(Room room, RoomStatus status) {
    if (room.getStatus() == RoomStatus.ACTIVE) rooms.recordCapacity(AnalyticsRange.today(), -1);
    if (status == RoomStatus.ACTIVE) rooms.recordCapacity(AnalyticsRange.today(), 1);
    room.setStatus(status);
    rooms.flush();
    return mapper.toResponse(room);
  }

  @Override
  public void delete(Jwt user, Long id) {
    require(admin(user));
    Room room = forUpdate(id);
    usage.requireUnused(id);
    if (room.getStatus() == RoomStatus.ACTIVE) rooms.recordCapacity(AnalyticsRange.today(), -1);
    room.setDeleted(true);
    room.setDeletedAt(LocalDateTime.now());
  }

  @Override
  @Transactional(readOnly = true)
  public List<RoomResponse> activeRooms(BigDecimal maxPrice) {
    if (maxPrice != null && maxPrice.signum() < 0)
      throw new IllegalArgumentException("Giá tối đa không được âm");
    var filter = new RoomFilterRequest();
    filter.setMaxPrice(maxPrice);
    return rooms.findAll(RoomSpecification.matching(filter, false), Sort.by("id")).stream()
        .map(mapper::toResponse)
        .toList();
  }

  @Override
  public RoomResponse bookableRoom(Long id) {
    // Chờ giao dịch xóa hoặc đổi trạng thái đang giữ khóa ghi trên cùng phòng.
    return rooms
        .findBookableByIdAndDeletedFalse(id)
        .filter(r -> r.getStatus() == RoomStatus.ACTIVE)
        .map(mapper::toResponse)
        .orElseThrow(this::missing);
  }
}
