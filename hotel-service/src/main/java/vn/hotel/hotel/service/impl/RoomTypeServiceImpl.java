package vn.hotel.hotel.service.impl;

import static vn.hotel.shared.Guard.require;

import java.time.LocalDateTime;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.hotel.hotel.dto.request.*;
import vn.hotel.hotel.dto.response.RoomTypeResponse;
import vn.hotel.hotel.entity.RoomType;
import vn.hotel.hotel.mapper.RoomTypeMapper;
import vn.hotel.hotel.repository.RoomRepository;
import vn.hotel.hotel.repository.RoomTypeRepository;
import vn.hotel.hotel.service.RoomTypeService;
import vn.hotel.hotel.specification.RoomTypeSpecification;
import vn.hotel.shared.dto.response.PageResponse;
import vn.hotel.shared.exception.*;

@Service
@Transactional
@RequiredArgsConstructor
public class RoomTypeServiceImpl implements RoomTypeService {
  private static final Map<String, String> SORT_FIELDS =
      Map.of("id", "id", "pricePerNight", "pricePerNight");

  private final RoomTypeRepository types;
  private final RoomRepository rooms;
  private final RoomTypeMapper mapper;

  private void requireAdmin(Jwt user) {
    require(user != null && "ADMIN".equals(user.getClaimAsString("role")));
  }

  @Override
  public RoomTypeResponse create(Jwt user, RoomTypeCreateRequest request) {
    requireAdmin(user);
    if (types.existsByName(request.name()))
      throw new DuplicateResourceException("Tên loại phòng đã tồn tại");
    return mapper.toResponse(types.saveAndFlush(mapper.toEntity(request)));
  }

  @Override
  @Transactional(readOnly = true)
  public PageResponse<RoomTypeResponse> list(RoomTypeFilterRequest filter) {
    var spec = RoomTypeSpecification.matching(filter);
    var page = RoomPages.pageable(filter, SORT_FIELDS);
    return RoomPages.response(types.findAll(spec, page).map(mapper::toResponse));
  }

  @Override
  @Transactional(readOnly = true)
  public RoomTypeResponse detail(Long id) {
    return types.findByIdAndDeletedFalse(id).map(mapper::toResponse).orElseThrow(this::missing);
  }

  private ResourceNotFoundException missing() {
    return new ResourceNotFoundException("Không tìm thấy loại phòng");
  }

  private RoomType forUpdate(Long id) {
    return types.findLockedByIdAndDeletedFalse(id).orElseThrow(this::missing);
  }

  @Override
  public RoomTypeResponse update(Jwt user, Long id, RoomTypeUpdateRequest request) {
    requireAdmin(user);
    RoomType type = forUpdate(id);
    if (types.existsByNameAndIdNot(request.name(), id))
      throw new DuplicateResourceException("Tên loại phòng đã tồn tại");
    mapper.update(request, type);
    types.flush();
    return mapper.toResponse(type);
  }

  @Override
  public void delete(Jwt user, Long id) {
    requireAdmin(user);
    RoomType type = forUpdate(id);
    if (rooms.existsByRoomTypeIdAndDeletedFalse(id))
      throw new BusinessException("Không thể xóa loại phòng đang được sử dụng");
    type.setDeleted(true);
    type.setDeletedAt(LocalDateTime.now());
  }
}
