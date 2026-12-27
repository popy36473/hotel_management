package vn.hotel.billing.controller;

import static org.springframework.http.HttpStatus.OK;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import vn.hotel.billing.dto.response.DepositResponse;
import vn.hotel.billing.payment.DepositService;
import vn.hotel.shared.dto.response.ApiResponse;

@RestController
@RequestMapping("/api/payments")
@RequiredArgsConstructor
public class DepositController {
  private final DepositService service;

  @GetMapping("/bookings/{id}")
  public ResponseEntity<ApiResponse<DepositResponse>> status(
      @AuthenticationPrincipal Jwt user, @PathVariable String id) {
    return ApiResponse.success(OK, service.status(user, id));
  }

  @PostMapping("/bookings/{id}/link")
  public ResponseEntity<ApiResponse<DepositResponse>> link(
      @AuthenticationPrincipal Jwt user, @PathVariable String id) {
    return ApiResponse.success(OK, service.checkout(user, id));
  }

  @PostMapping(value = "/payos/webhook", consumes = "application/json")
  public ResponseEntity<Void> webhook(@RequestBody String body) {
    service.webhook(body);
    return ResponseEntity.ok().build();
  }
}
