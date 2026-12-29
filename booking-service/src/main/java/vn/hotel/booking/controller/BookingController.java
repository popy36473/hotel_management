package vn.hotel.booking.controller;

import static org.springframework.http.HttpStatus.*;

import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;
import vn.hotel.booking.dto.request.BookingRequest;
import vn.hotel.booking.dto.request.Cancellation;
import vn.hotel.booking.dto.request.DebtCheckout;
import vn.hotel.booking.dto.response.BookingResponse;
import vn.hotel.booking.dto.response.DeskStay;
import vn.hotel.booking.service.BookingService;
import vn.hotel.shared.Guard;
import vn.hotel.shared.Stay;
import vn.hotel.shared.dto.response.ApiResponse;

@RestController
@RequiredArgsConstructor
public class BookingController {
  private final BookingService service;

  @PostMapping("/api/bookings")
  public ResponseEntity<ApiResponse<BookingResponse>> create(
      @AuthenticationPrincipal Jwt user,
      @RequestHeader("Idempotency-Key") String key,
      @Valid @RequestBody BookingRequest request) {
    return ApiResponse.success(ACCEPTED, service.create(Guard.userId(user), key, request));
  }

  @GetMapping("/api/bookings")
  public ResponseEntity<ApiResponse<List<BookingResponse>>> list(
      @AuthenticationPrincipal Jwt user) {
    return ApiResponse.success(OK, service.list(user));
  }

  @GetMapping("/api/bookings/desk-stays")
  public ResponseEntity<ApiResponse<List<DeskStay>>> deskStays(@AuthenticationPrincipal Jwt user) {
    return ApiResponse.success(OK, service.deskStays(user));
  }

  @GetMapping("/api/bookings/{id}")
  public ResponseEntity<ApiResponse<BookingResponse>> detail(
      @AuthenticationPrincipal Jwt user, @PathVariable String id) {
    return ApiResponse.success(OK, service.detail(user, id));
  }

  @PutMapping("/api/bookings/{id}")
  public ResponseEntity<ApiResponse<Void>> edit(
      @AuthenticationPrincipal Jwt user,
      @PathVariable String id,
      @Valid @RequestBody Stay request) {
    service.edit(user, id, request);
    return ApiResponse.success(OK, null);
  }

  @PostMapping("/api/bookings/{id}/cancel")
  public ResponseEntity<ApiResponse<Void>> cancel(
      @AuthenticationPrincipal Jwt user, @PathVariable String id,
      @Valid @RequestBody(required = false) Cancellation cancellation) {
    service.cancel(user, id, cancellation);
    return ApiResponse.success(OK, null);
  }

  @PostMapping("/api/bookings/{id}/check-in")
  public ResponseEntity<ApiResponse<Void>> checkIn(
      @AuthenticationPrincipal Jwt user, @PathVariable String id) {
    service.checkIn(user, id);
    return ApiResponse.success(OK, null);
  }

  @PostMapping("/api/bookings/{id}/check-out-debt")
  public ResponseEntity<ApiResponse<Void>> checkOutDebt(@AuthenticationPrincipal Jwt user,
      @PathVariable String id, @RequestHeader("Idempotency-Key") String key,
      @Valid @RequestBody DebtCheckout debt) {
    service.checkOutDebt(user, id, key, debt);
    return ApiResponse.success(OK, null);
  }

  @PostMapping("/api/bookings/{id}/check-out")
  public ResponseEntity<ApiResponse<Void>> checkOut(
      @AuthenticationPrincipal Jwt user, @PathVariable String id) {
    service.checkOut(user, id);
    return ApiResponse.success(OK, null);
  }
}
