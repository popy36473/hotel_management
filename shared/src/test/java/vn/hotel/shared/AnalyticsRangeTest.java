package vn.hotel.shared;

import static org.junit.jupiter.api.Assertions.*;

import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.server.ResponseStatusException;

class AnalyticsRangeTest {
  @Test
  void vietnameseMidnightBoundariesAndEqualPreviousWindow() {
    var range = new AnalyticsRange(LocalDate.parse("2024-02-29"), LocalDate.parse("2024-03-01"));
    assertEquals("2024-02-27", range.previousFrom().toString());
    assertEquals("2024-02-26T17:00:00Z", range.start().toInstant().toString());
    assertEquals("2024-03-01T17:00:00Z", range.end().toInstant().toString());
    var day = AnalyticsRange.today();
    assertThrows(IllegalArgumentException.class, () -> new AnalyticsRange(day, day.plusDays(1)));
    assertThrows(IllegalArgumentException.class, () -> new AnalyticsRange(day, day.minusDays(1)));
    assertThrows(IllegalArgumentException.class, () -> new AnalyticsRange(day.minusDays(366), day));
    assertDoesNotThrow(() -> new AnalyticsRange(day.minusDays(365), day));
  }

  @Test
  void staffAccessIsNotEnoughToReadAnalytics() {
    for (String role : new String[] {"CUSTOMER", "RECEPTIONIST", "ADMIN"}) {
      var user = Jwt.withTokenValue("test").subject("9").header("alg", "none").claim("role", role).build();
      if ("ADMIN".equals(role)) Guard.requireAdmin(user);
      else assertEquals(403, assertThrows(ResponseStatusException.class,
          () -> Guard.requireAdmin(user)).getStatusCode().value());
    }
  }
}
