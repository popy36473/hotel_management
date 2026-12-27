package vn.hotel.billing;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.ContextConfiguration;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import vn.hotel.billing.controller.InvoiceAnalyticsController;
import vn.hotel.billing.dto.response.InvoiceAnalytics;
import vn.hotel.billing.repository.InvoiceAnalyticsRepository;
import vn.hotel.shared.AnalyticsRange;
import vn.hotel.shared.Guard;
import vn.hotel.shared.exception.GlobalExceptionHandler;

@WebMvcTest
@ContextConfiguration(classes = {InvoiceAnalyticsController.class, Guard.class, GlobalExceptionHandler.class})
class InvoiceAnalyticsApiTest {
  @Autowired MockMvc mvc;
  @MockitoBean JwtDecoder jwt;
  @MockitoBean InvoiceAnalyticsRepository reports;

  private String bearer(String role) {
    when(jwt.decode(role)).thenReturn(Jwt.withTokenValue(role).subject("19").header("alg", "none")
        .claim("role", role).build());
    return "Bearer " + role;
  }

  @Test
  void onlyAdminsSeeExactVndAndReceiptDatesWithoutPaymentCredentials() throws Exception {
    var date = LocalDate.of(2024, 2, 29);
    var at = date.atStartOfDay(AnalyticsRange.ZONE).toOffsetDateTime();
    var report = new InvoiceAnalytics(date, date, date,
        List.of(new InvoiceAnalytics.Revenue(date, "9007199254740993", "120000", null)),
        List.of(new InvoiceAnalytics.Collection(date, "30000")),
        List.of(new InvoiceAnalytics.Receipt("booking", at, "30000", true,"DEPOSIT","PAYOS")), List.of(),
        new InvoiceAnalytics.History(0, 0, "0", 1), new InvoiceAnalytics.Breakdown("30000","0","0","30000","0"),
        new InvoiceAnalytics.Refunds("0","0","30000"));
    when(reports.summary(new AnalyticsRange(date, date))).thenReturn(report);
    String url = "/api/invoices/analytics/summary?from=2024-02-29&to=2024-02-29";
    mvc.perform(get(url)).andExpect(status().isUnauthorized());
    mvc.perform(get(url).header("Authorization", bearer("CUSTOMER"))).andExpect(status().isForbidden());
    mvc.perform(get(url).header("Authorization", bearer("RECEPTIONIST"))).andExpect(status().isForbidden());
    mvc.perform(get("/api/invoices/analytics/summary?from=2024-02-30&to=2024-03-01")
        .header("Authorization", bearer("ADMIN"))).andExpect(status().isBadRequest());
    verifyNoInteractions(reports);
    mvc.perform(get(url).header("Authorization", bearer("ADMIN"))).andExpect(status().isOk())
        .andExpect(jsonPath("$.success").value(true))
        .andExpect(jsonPath("$.data.trackingSince").value("2024-02-29"))
        .andExpect(jsonPath("$.data.revenue[0].rooms").value("9007199254740993"))
        .andExpect(jsonPath("$.data.revenue[0].due").hasJsonPath())
        .andExpect(jsonPath("$.data.latest[0].creditedAt").isString())
        .andExpect(jsonPath("$.data.latest[0].underReview").value(true))
        .andExpect(jsonPath("$.data.latest[0].paymentReference").doesNotHaveJsonPath())
        .andExpect(jsonPath("$.data.latest[0].checkoutUrl").doesNotHaveJsonPath());
  }
}
