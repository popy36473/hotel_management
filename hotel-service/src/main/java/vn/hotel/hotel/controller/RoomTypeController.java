package vn.hotel.hotel.controller;

import static org.springframework.http.HttpStatus.*;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import vn.hotel.hotel.dto.request.*;
import vn.hotel.hotel.dto.response.RoomTypeResponse;
import vn.hotel.hotel.service.RoomTypeService;
import vn.hotel.shared.dto.response.ApiResponse;
import vn.hotel.shared.dto.response.PageResponse;

@RestController
@RequestMapping("/api/room-types")
@RequiredArgsConstructor
public class RoomTypeController {
  private final RoomTypeService service;

  @PostMapping
  public ResponseEntity<ApiResponse<RoomTypeResponse>> create(
      @AuthenticationPrincipal Jwt user, @Valid @RequestBody RoomTypeCreateRequest request) {
    return ApiResponse.success(CREATED, "Thêm loại phòng thành công", service.create(user, request));
  }

  @GetMapping
  public ResponseEntity<ApiResponse<PageResponse<RoomTypeResponse>>> list(
      @Valid @ModelAttribute RoomTypeFilterRequest filter) {
    return ApiResponse.success(OK, service.list(filter));
  }

  @GetMapping("/{id}")
  public ResponseEntity<ApiResponse<RoomTypeResponse>> detail(@Positive @PathVariable Long id) {
    return ApiResponse.success(OK, "Lấy thông tin loại phòng thành công", service.detail(id));
  }

  @PutMapping("/{id}")
  public ResponseEntity<ApiResponse<RoomTypeResponse>> update(
      @AuthenticationPrincipal Jwt user,
      @Positive @PathVariable Long id,
      @Valid @RequestBody RoomTypeUpdateRequest request) {
    return ApiResponse.success(
        OK, "Cập nhật loại phòng thành công", service.update(user, id, request));
  }

  @DeleteMapping("/{id}")
  public ResponseEntity<ApiResponse<Void>> delete(
      @AuthenticationPrincipal Jwt user, @Positive @PathVariable Long id) {
    service.delete(user, id);
    return ApiResponse.success(OK, "Xóa loại phòng thành công", null);
  }
}
