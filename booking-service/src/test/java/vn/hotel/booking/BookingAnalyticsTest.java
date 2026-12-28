package vn.hotel.booking;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.jdbc.JdbcTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.server.ResponseStatusException;
import vn.hotel.booking.client.AvailabilityClient;
import vn.hotel.booking.client.GuestClient;
import vn.hotel.booking.client.HotelClient;
import vn.hotel.booking.controller.BookingAnalyticsController;
import vn.hotel.booking.repository.BookingAnalyticsRepository;
import vn.hotel.shared.AnalyticsRange;
import vn.hotel.shared.RoomBlock;

// H2 uses the session time zone when casting a timestamp with time zone to DATE.
@JdbcTest(properties = "spring.datasource.url=jdbc:h2:mem:bookstats;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;TIME ZONE=Asia/Ho_Chi_Minh")
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class BookingAnalyticsTest {
  @Autowired JdbcTemplate db;
  private final LocalDate today = AnalyticsRange.today();
  private final LocalDate start = today.minusDays(2);
  private final AnalyticsRange range = new AnalyticsRange(start, today);

  private Jwt role(String role) {
    return Jwt.withTokenValue("test").subject("1").header("alg", "none").claim("role", role).build();
  }

  private void row(String id, long room, String state, OffsetDateTime created, LocalDate in, LocalDate out) {
    db.update("""
        insert into bookings(id,customer,room_id,state,created,arrival,departure,checked_in_on,
            checked_out_on,booked_type,booked_number,rate,total,rev,request_key)
        values (?,3,?,?,?,?,?,?,?,'DELUXE','A03',200000,400000,1,?)
        """, id, room, state, created, in == null ? today : in, in == null ? today.plusDays(2) : today,
        in, out, id);
  }

  @Test
  void creationDatesAreLocalAndActualNightsExcludeDepartureAndHolds() {
    var dbReport = new BookingAnalyticsRepository(db);
    var boundary = start.atStartOfDay(AnalyticsRange.ZONE).toOffsetDateTime();
    row("early", 1, "CHECKED_OUT", boundary.minusSeconds(1), start.minusDays(3), start.plusDays(1));
    row("sameDay", 2, "CHECKED_OUT", boundary, start, start);
    row("active", 3, "CHECKED_IN", boundary.plusHours(1), start, null);
    row("cancel", 1, "CANCELLED", boundary.plusHours(2), null, null);
    row("later", 4, "CONFIRMED", boundary.plusHours(3), null, null);
    row("future", 5, "PENDING", range.end(), null, null);
    var result = dbReport.summary(range);
    assertEquals(4, result.current().values().stream().mapToLong(Long::longValue).sum());
    assertEquals(1L, result.previous().get("CHECKED_OUT"));
    assertEquals(4, result.daily().getFirst().count());
    assertEquals(3, result.topTypes().getFirst().count());
    assertEquals(1, result.inUse());
    assertEquals("later", dbReport.arrivals(today).getFirst().id());
    assertEquals("active", dbReport.departures(today).getFirst().id());
    var guests = mock(GuestClient.class);
    when(guests.names(Set.of(3L))).thenThrow(new ResponseStatusException(
        org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE));
    var desk = new BookingAnalyticsController(dbReport, null, null, guests).today(role("ADMIN")).getBody().getData();
    assertTrue(desk.namesUnavailable());
    assertEquals(1, desk.departures().size());
    verify(guests, times(1)).names(Set.of(3L));
    assertEquals(2L, result.nights().get(3).used());
    assertEquals(1L, result.nights().get(4).used());
    assertEquals(1L, result.nights().getLast().used());
    assertEquals(4, result.latest().size());
  }

  @Test
  void includesAllDaysAndBookingsEvenWhenThePreviewIsLimited() {
    var year = new AnalyticsRange(today.minusDays(365), today);
    var startOfToday = today.atStartOfDay(AnalyticsRange.ZONE).toOffsetDateTime();
    for (int i = 0; i < 41; i++) {
      row("stay-" + i, i + 1L, "CHECKED_IN", startOfToday, today, null);
    }
    var result = new BookingAnalyticsRepository(db).summary(year);
    assertEquals(732, result.nights().size());
    assertEquals(41L, result.nights().getLast().used());
    assertEquals(41L, result.current().get("CHECKED_IN"));
    assertEquals(5, result.latest().size());
    assertEquals(41, result.topTypes().getFirst().count());
  }

  @Test
  void noRowsAndLegacyNightsAreDifferent() {
    var reports = new BookingAnalyticsRepository(db);
    var empty = reports.summary(range);
    assertTrue(empty.daily().isEmpty());
    assertTrue(empty.topTypes().isEmpty());
    assertEquals(0L, empty.nights().getLast().used());
    row("legacy", 9L, "CHECKED_OUT", range.start(), start, null);
    assertNull(reports.summary(range).nights().get(3).used());
  }

  @Test
  void upstreamAuthorizationFailureDoesNotInvalidateAdminSession() {
    var hotel = mock(HotelClient.class);
    var availability = mock(AvailabilityClient.class);
    var controller = new BookingAnalyticsController(new BookingAnalyticsRepository(db), hotel, availability, null);
    var upstream = new ResponseStatusException(org.springframework.http.HttpStatus.UNAUTHORIZED);
    when(hotel.activeRoomIds()).thenThrow(upstream).thenReturn(Set.of(3L));
    when(availability.blocks(today)).thenThrow(upstream);
    for (int i = 0; i < 2; i++) {
      var failure = assertThrows(ResponseStatusException.class, () -> controller.availability(role("ADMIN")));
      assertEquals(503, failure.getStatusCode().value());
    }
    verify(availability).blocks(today);
    assertTrue(controller.summary(role("ADMIN"), start, today).getBody().getData().current().isEmpty());
  }

  @Test
  void snapshotUsesOnlyActiveRoomsAndNeverSubtractsGuestsTwice() {
    var hotel = mock(HotelClient.class);
    var availability = mock(AvailabilityClient.class);
    var controller = new BookingAnalyticsController(new BookingAnalyticsRepository(db), hotel, availability, null);
    var customer = role("CUSTOMER");
    assertEquals(403, assertThrows(ResponseStatusException.class,
        () -> controller.summary(customer, start, today)).getStatusCode().value());
    assertThrows(ResponseStatusException.class, () -> controller.availability(customer));
    assertThrows(ResponseStatusException.class, () -> controller.today(customer));
    verifyNoInteractions(hotel, availability);
    row("active", 2, "CHECKED_IN", range.start(), start, null);
    when(hotel.activeRoomIds()).thenReturn(Set.of(1L, 2L, 3L, 4L));
    when(availability.blocks(today)).thenReturn(List.of(new RoomBlock(2L, true), new RoomBlock(3L, false),
        new RoomBlock(4L, true), new RoomBlock(5L, false)));
    var result = controller.availability(role("ADMIN")).getBody().getData();
    assertEquals(1, result.free());
    assertEquals(1, result.held());
    assertEquals(1, result.reserved());
  }
}
