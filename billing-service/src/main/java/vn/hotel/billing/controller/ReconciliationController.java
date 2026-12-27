package vn.hotel.billing.controller;

import static org.springframework.http.HttpStatus.OK;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import vn.hotel.billing.payment.ReconciliationService;
import vn.hotel.shared.dto.response.ApiResponse;

@RestController
@RequestMapping("/api/invoices/reconciliation")
@RequiredArgsConstructor
public class ReconciliationController {
  private final ReconciliationService service;

  @GetMapping
  public ResponseEntity<ApiResponse<ReconciliationService.Queue>> queue(@AuthenticationPrincipal Jwt user) {
    return ApiResponse.success(OK, service.queue(user));
  }

  @GetMapping("/{id}/{caseId}/payos")
  public ResponseEntity<ApiResponse<ReconciliationService.Inspection>> inspect(
      @AuthenticationPrincipal Jwt user, @PathVariable String id, @PathVariable String caseId) {
    return ApiResponse.success(OK, service.inspect(user, id, caseId));
  }

  @PostMapping("/{id}/{caseId}/resolve")
  public ResponseEntity<ApiResponse<ReconciliationService.Record>> resolve(
      @AuthenticationPrincipal Jwt user, @PathVariable String id, @PathVariable String caseId,
      @RequestHeader("Idempotency-Key") String key, @Valid @RequestBody ReconciliationService.Decision action) {
    return ApiResponse.success(OK, service.resolve(user, id, caseId, key, action));
  }
}
