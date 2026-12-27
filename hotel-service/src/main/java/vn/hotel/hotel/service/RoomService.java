package vn.hotel.hotel.service;

import java.math.BigDecimal;
import java.util.List;
import org.springframework.security.oauth2.jwt.Jwt;
import vn.hotel.hotel.dto.request.*;
import vn.hotel.hotel.dto.response.RoomResponse;
import vn.hotel.shared.dto.response.PageResponse;

public interface RoomService {
  PageResponse<RoomResponse> list(Jwt user, RoomFilterRequest filter);

  RoomResponse detail(Jwt user, Long id);

  RoomResponse create(Jwt user, RoomCreateRequest request);

  RoomResponse update(Jwt user, Long id, RoomUpdateRequest request);

  void requestCleaning(Long id, String bookingId);

  RoomResponse changeStatus(Jwt user, Long id, RoomStatusRequest request);

  void delete(Jwt user, Long id);

  List<RoomResponse> activeRooms(BigDecimal maxPrice);

  RoomResponse bookableRoom(Long id);
}
