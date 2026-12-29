package vn.hotel.billing.controller;

import static org.springframework.http.HttpStatus.OK;

import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import vn.hotel.billing.payment.RefundAccounts;
import vn.hotel.shared.dto.response.ApiResponse;

@RestController
@RequestMapping("/api/invoices/refunds")
@RequiredArgsConstructor
public class RefundController {
  private final RefundAccounts accounts;

  @GetMapping
  public ResponseEntity<ApiResponse<List<RefundAccounts.Notice>>> mine(@AuthenticationPrincipal Jwt user) {
    return ApiResponse.success(OK, accounts.mine(user));
  }

  @PutMapping("/{id}")
  public ResponseEntity<ApiResponse<Void>> save(@AuthenticationPrincipal Jwt user,
      @PathVariable String id, @Valid @RequestBody RefundAccounts.Update request) {
    accounts.save(user,id,request);
    return ApiResponse.success(OK,null);
  }

  @PostMapping("/{id}/claim")
  public ResponseEntity<ApiResponse<RefundAccounts.Recipient>> claim(@AuthenticationPrincipal Jwt user,
      @PathVariable String id) {
    return ApiResponse.success(OK, accounts.claim(user,id));
  }

  @PostMapping("/{id}/release")
  public ResponseEntity<ApiResponse<Void>> release(@AuthenticationPrincipal Jwt user,
      @PathVariable String id, @RequestParam String revision) {
    accounts.release(user,id,revision);
    return ApiResponse.success(OK,null);
  }
}
