package vn.hotel.billing.controller;

import static org.springframework.http.HttpStatus.*;

import jakarta.validation.Valid;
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
import vn.hotel.billing.dto.request.ChargeQuantityRequest;
import vn.hotel.billing.dto.request.ChargeRequest;
import vn.hotel.billing.dto.response.InvoiceResponse;
import vn.hotel.billing.service.BillingService;
import vn.hotel.shared.dto.response.ApiResponse;

@RestController
@RequiredArgsConstructor
public class BillingController {
  private final BillingService service;

  @GetMapping("/api/invoices/booking/{id}")
  public ResponseEntity<ApiResponse<InvoiceResponse>> invoice(
      @AuthenticationPrincipal Jwt user, @PathVariable String id) {
    return ApiResponse.success(OK, service.invoice(user, id));
  }

  @PostMapping("/api/invoices/booking/{id}/items")
  public ResponseEntity<ApiResponse<Void>> charge(
      @AuthenticationPrincipal Jwt user,
      @PathVariable String id,
      @RequestHeader("Idempotency-Key") String key,
      @Valid @RequestBody ChargeRequest request) {
    service.charge(user, id, new ChargeRequest(request.label(), request.amount(), request.quantity(), key));
    return ApiResponse.success(CREATED, null);
  }

  @PutMapping("/api/invoices/booking/{id}/items/{itemId}")
  public ResponseEntity<ApiResponse<Void>> changeQuantity(
      @AuthenticationPrincipal Jwt user, @PathVariable String id, @PathVariable String itemId,
      @RequestHeader("Idempotency-Key") String key, @Valid @RequestBody ChargeQuantityRequest request) {
    service.changeQuantity(user, id, itemId, request.expectedQuantity().intValueExact(),
        request.quantity().intValueExact(), key);
    return ApiResponse.success(OK, null);
  }
}
