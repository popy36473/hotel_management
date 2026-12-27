package vn.hotel.billing.controller;

import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.hotel.billing.dto.response.InvoiceAnalytics;
import vn.hotel.billing.repository.InvoiceAnalyticsRepository;
import vn.hotel.shared.AnalyticsRange;
import vn.hotel.shared.Guard;
import vn.hotel.shared.dto.response.ApiResponse;

@RestController
@RequiredArgsConstructor
public class InvoiceAnalyticsController {
  private final InvoiceAnalyticsRepository reports;

  @GetMapping("/api/invoices/analytics/summary")
  public ResponseEntity<ApiResponse<InvoiceAnalytics>> summary(@AuthenticationPrincipal Jwt user,
      @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
      @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
    Guard.requireAdmin(user);
    return ApiResponse.success(HttpStatus.OK, reports.summary(new AnalyticsRange(from, to)));
  }
}
