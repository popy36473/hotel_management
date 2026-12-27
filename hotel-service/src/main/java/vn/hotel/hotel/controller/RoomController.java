package vn.hotel.hotel.controller;

import static org.springframework.http.HttpStatus.*;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import java.math.BigDecimal;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import vn.hotel.hotel.dto.request.*;
import vn.hotel.hotel.dto.response.RoomResponse;
import vn.hotel.hotel.service.RoomService;
import vn.hotel.shared.dto.response.ApiResponse;
import vn.hotel.shared.dto.response.PageResponse;

@RestController
@RequiredArgsConstructor
public class RoomController {
  private final RoomService service;

  @PostMapping("/api/rooms")
  public ResponseEntity<ApiResponse<RoomResponse>> create(
      @AuthenticationPrincipal Jwt user, @Valid @RequestBody RoomCreateRequest request) {
    return ApiResponse.success(CREATED, "Thêm phòng thành công", service.create(user, request));
  }

  @GetMapping("/api/rooms")
  public ResponseEntity<ApiResponse<PageResponse<RoomResponse>>> list(
      @AuthenticationPrincipal Jwt user, @Valid @ModelAttribute RoomFilterRequest filter) {
    return ApiResponse.success(OK, service.list(user, filter));
  }

  @GetMapping("/api/rooms/{id}")
  public ResponseEntity<ApiResponse<RoomResponse>> detail(
      @AuthenticationPrincipal Jwt user, @Positive @PathVariable Long id) {
    return ApiResponse.success(OK, "Lấy thông tin phòng thành công", service.detail(user, id));
  }

  @PutMapping("/api/rooms/{id}")
  public ResponseEntity<ApiResponse<RoomResponse>> update(
      @AuthenticationPrincipal Jwt user,
      @Positive @PathVariable Long id,
      @Valid @RequestBody RoomUpdateRequest request) {
    return ApiResponse.success(OK, "Cập nhật phòng thành công", service.update(user, id, request));
  }

  @PatchMapping("/api/rooms/{id}/status")
  public ResponseEntity<ApiResponse<RoomResponse>> changeStatus(
      @AuthenticationPrincipal Jwt user,
      @Positive @PathVariable Long id,
      @Valid @RequestBody RoomStatusRequest request) {
    return ApiResponse.success(
        OK, "Cập nhật trạng thái thành công", service.changeStatus(user, id, request));
  }

  @DeleteMapping("/api/rooms/{id}")
  public ResponseEntity<ApiResponse<Void>> delete(
      @AuthenticationPrincipal Jwt user, @Positive @PathVariable Long id) {
    service.delete(user, id);
    return ApiResponse.success(OK, "Xóa phòng thành công", null);
  }

  @PutMapping("/internal/rooms/{id}/cleaning")
  @ResponseStatus(NO_CONTENT)
  public void requestCleaning(@Positive @PathVariable Long id, @RequestParam java.util.UUID bookingId) {
    service.requestCleaning(id, bookingId.toString());
  }

  @GetMapping("/internal/rooms")
  public List<RoomResponse> internalList(@RequestParam(required = false) BigDecimal maxPrice) {
    return service.activeRooms(maxPrice);
  }

  @GetMapping("/internal/rooms/{id}")
  public RoomResponse internalDetail(@Positive @PathVariable Long id) {
    return service.bookableRoom(id);
  }
}
