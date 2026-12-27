package vn.hotel.booking;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.ContextConfiguration;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import vn.hotel.booking.client.AvailabilityClient;
import vn.hotel.booking.client.GuestClient;
import vn.hotel.booking.client.HotelClient;
import vn.hotel.booking.controller.BookingAnalyticsController;
import vn.hotel.booking.dto.response.BookingAnalytics;
import vn.hotel.booking.repository.BookingAnalyticsRepository;
import vn.hotel.shared.AnalyticsRange;
import vn.hotel.shared.Guard;
import vn.hotel.shared.exception.GlobalExceptionHandler;

@WebMvcTest
@ContextConfiguration(classes = {BookingAnalyticsController.class, Guard.class, GlobalExceptionHandler.class})
class BookingAnalyticsApiTest {
  @Autowired MockMvc mvc;
  @MockitoBean JwtDecoder jwt;
  @MockitoBean BookingAnalyticsRepository reports;
  @MockitoBean GuestClient guests;
  @MockitoBean AvailabilityClient availability;
  @MockitoBean HotelClient hotel;

  private String bearer(String role) {
    when(jwt.decode(role)).thenReturn(Jwt.withTokenValue(role).subject("19").header("alg", "none")
        .claim("role", role).build());
    return "Bearer " + role;
  }

  private static final String BASE = "/api/bookings/analytics/";
  private static final String SUMMARY = "summary?from=2024-02-29&to=2024-02-29";

  @Test
  void deniesNonAdminsBeforeLookingUpBookingsOrGuestNames() throws Exception {
    for (String path : List.of(SUMMARY, "today", "availability")) {
      mvc.perform(get(BASE + path)).andExpect(status().isUnauthorized());
      for (String role : List.of("CUSTOMER", "RECEPTIONIST"))
        mvc.perform(get(BASE + path).header("Authorization", bearer(role))).andExpect(status().isForbidden());
    }
    verifyNoInteractions(reports, guests, hotel, availability);
  }

  @Test
  void parsesTheHotelDateAndSerializesMissingNightsExplicitly() throws Exception {
    var day = LocalDate.of(2024, 2, 29);
    var report = new BookingAnalytics(day, day, day, Map.of("CONFIRMED", 1L), Map.of(),
        List.of(new BookingAnalytics.Daily(day, 1)), List.of(new BookingAnalytics.Night(day, null)),
        List.of(), 1, 0, List.of());
    when(reports.summary(new AnalyticsRange(day, day))).thenReturn(report);
    mvc.perform(get(BASE + "summary?from=2024-02-01&to=2024-01-31")
        .header("Authorization", bearer("ADMIN"))).andExpect(status().isBadRequest());
    verifyNoInteractions(reports);
    mvc.perform(get(BASE + SUMMARY).header("Authorization", bearer("ADMIN"))).andExpect(status().isOk())
        .andExpect(jsonPath("$.data.current.CONFIRMED").value(1))
        .andExpect(jsonPath("$.data.nights[0].date").value("2024-02-29"))
        .andExpect(jsonPath("$.data.nights[0].used").hasJsonPath())
        .andExpect(jsonPath("$.data.nights[0].used").isEmpty())
        .andExpect(jsonPath("$.data.unclassified").value(1));
    verifyNoInteractions(guests, hotel, availability);
  }
}
