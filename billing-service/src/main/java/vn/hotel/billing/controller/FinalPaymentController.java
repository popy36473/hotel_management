package vn.hotel.billing.controller;

import static org.springframework.http.HttpStatus.OK;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import vn.hotel.billing.payment.FinalPaymentService;
import vn.hotel.billing.payment.FinalPaymentService.Balance;
import vn.hotel.shared.dto.response.ApiResponse;

@RestController
@RequiredArgsConstructor
public class FinalPaymentController {
  private static final String BASE = "/api/invoices/booking/{id}";
  private final FinalPaymentService payments;
  public record Cash(
      @jakarta.validation.constraints.NotNull @Positive @jakarta.validation.constraints.Digits(integer=16,fraction=0)
      java.math.BigDecimal tendered,
      @jakarta.validation.constraints.NotNull @Positive @jakarta.validation.constraints.Digits(integer=16,fraction=0)
      java.math.BigDecimal expected) {}

  @GetMapping({BASE + "/balance", BASE + "/payments"})
  public ResponseEntity<ApiResponse<Balance>> balance(@AuthenticationPrincipal Jwt user, @PathVariable String id) {
    return ApiResponse.success(OK, payments.status(user,id,false));
  }

  @PostMapping("/api/invoices/reconciliation/{id}/orders/{code}/refresh")
  public ResponseEntity<ApiResponse<Balance>> reconcile(@AuthenticationPrincipal Jwt user,
      @PathVariable String id, @PathVariable long code) {
    return ApiResponse.success(OK, payments.reconcile(user, id, code));
  }

  @GetMapping(BASE + "/payments/status")
  public ResponseEntity<ApiResponse<Balance>> status(@AuthenticationPrincipal Jwt user, @PathVariable String id) {
    return ApiResponse.success(OK, payments.status(user,id,true));
  }

  @PostMapping(BASE + "/payments/cash")
  public ResponseEntity<ApiResponse<Balance>> cash(@AuthenticationPrincipal Jwt user, @PathVariable String id,
      @RequestHeader("Idempotency-Key") String key, @Valid @RequestBody Cash cash) {
    return ApiResponse.success(OK, payments.cash(user,id,key,cash.tendered().longValueExact(),cash.expected().longValueExact()));
  }

  @PostMapping(BASE + "/payments/payos")
  public ResponseEntity<ApiResponse<Balance>> link(@AuthenticationPrincipal Jwt user, @PathVariable String id,
      @RequestHeader("Idempotency-Key") String key) {
    var order = payments.reserve(user,id,key);
    if (order != null && !payments.issue(id,order)) {
      // Report rejection only after the failed reservation has committed.
      throw new org.springframework.web.server.ResponseStatusException(
          org.springframework.http.HttpStatus.UNPROCESSABLE_ENTITY);
    }
    return balance(user,id);
  }

  @GetMapping("/internal/invoices/pending-checkouts")
  public java.util.List<String> pendingCheckouts(@RequestParam(defaultValue = "") String after) {
    return payments.pendingCheckouts(after);
  }

  @PostMapping("/internal/invoices/{id}/freeze-debt")
  public boolean freezeDebt(@PathVariable String id, @RequestBody FinalPaymentService.Debt debt) {
    return payments.freezeDebt(id, debt);
  }

  @GetMapping("/internal/invoices/{id}/frozen-debt")
  public boolean frozenDebt(@PathVariable String id, @RequestParam long total) {
    return payments.frozenDebt(id, total);
  }

  @PostMapping("/internal/invoices/{id}/freeze")
  public boolean freeze(@PathVariable String id, @RequestParam long total) {
    return payments.freeze(id,total);
  }
}
