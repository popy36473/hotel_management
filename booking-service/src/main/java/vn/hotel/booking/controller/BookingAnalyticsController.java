package vn.hotel.booking.controller;

import java.time.LocalDate;
import java.util.HashSet;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import vn.hotel.booking.client.AvailabilityClient;
import vn.hotel.booking.client.GuestClient;
import vn.hotel.booking.client.HotelClient;
import vn.hotel.booking.dto.response.BookingAnalytics;
import vn.hotel.booking.dto.response.BookingAnalytics.Availability;
import vn.hotel.booking.dto.response.BookingAnalytics.Desk;
import vn.hotel.booking.repository.BookingAnalyticsRepository;
import vn.hotel.shared.AnalyticsRange;
import vn.hotel.shared.Guard;
import vn.hotel.shared.dto.response.ApiResponse;

@RestController
@RequiredArgsConstructor
public class BookingAnalyticsController {
  private final BookingAnalyticsRepository reports;
  private final HotelClient hotel;
  private final AvailabilityClient availability;
  private final GuestClient guests;

  @GetMapping("/api/bookings/analytics/today")
  public ResponseEntity<ApiResponse<Desk>> today(@AuthenticationPrincipal Jwt user) {
    Guard.requireAdmin(user);
    var today = AnalyticsRange.today();
    var arrivals = reports.arrivals(today);
    var departures = reports.departures(today);
    var ids = new HashSet<Long>();
    arrivals.forEach(stay -> ids.add(stay.customer()));
    departures.forEach(stay -> ids.add(stay.customer()));
    try {
      Map<Long, String> names = ids.isEmpty() ? Map.of() : guests.names(ids);
      return ApiResponse.success(HttpStatus.OK, new Desk(today, arrivals, departures, names, false));
    } catch (feign.FeignException | ResponseStatusException unavailable) {
      return ApiResponse.success(HttpStatus.OK, new Desk(today, arrivals, departures, Map.of(), true));
    }
  }

  @GetMapping("/api/bookings/analytics/summary")
  public ResponseEntity<ApiResponse<BookingAnalytics>> summary(@AuthenticationPrincipal Jwt user,
      @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
      @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
    Guard.requireAdmin(user);
    return ApiResponse.success(HttpStatus.OK, reports.summary(new AnalyticsRange(from, to)));
  }

  // Use separate calls for the live snapshot and the historical report. No database
  // transaction is kept open while waiting for Hotel or Availability.
  @GetMapping("/api/bookings/analytics/availability")
  public ResponseEntity<ApiResponse<Availability>> availability(@AuthenticationPrincipal Jwt user) {
    Guard.requireAdmin(user);
    var today = AnalyticsRange.today();
    try {
      var free = new HashSet<>(hotel.activeRoomIds());
      free.removeAll(reports.occupied());
      long held = 0;
      long reserved = 0;
      for (var block : availability.blocks(today)) {
        if (free.remove(block.roomId())) {
          if (block.confirmed()) reserved++;
          else held++;
        }
      }
      return ApiResponse.success(HttpStatus.OK, new Availability(today, free.size(), held, reserved));
    } catch (feign.FeignException | ResponseStatusException unavailable) {
      // An internal client's 401 must not invalidate the administrator's browser session.
      throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
    }
  }
}
