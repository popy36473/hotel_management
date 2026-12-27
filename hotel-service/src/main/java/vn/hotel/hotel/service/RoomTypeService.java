package vn.hotel.hotel.service;

import org.springframework.security.oauth2.jwt.Jwt;
import vn.hotel.hotel.dto.request.*;
import vn.hotel.hotel.dto.response.RoomTypeResponse;
import vn.hotel.shared.dto.response.PageResponse;

public interface RoomTypeService {
  RoomTypeResponse create(Jwt user, RoomTypeCreateRequest request);

  PageResponse<RoomTypeResponse> list(RoomTypeFilterRequest filter);

  RoomTypeResponse detail(Long id);

  RoomTypeResponse update(Jwt user, Long id, RoomTypeUpdateRequest request);

  void delete(Jwt user, Long id);
}
