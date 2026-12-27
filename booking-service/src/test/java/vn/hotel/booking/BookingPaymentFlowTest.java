package vn.hotel.booking;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.time.Instant;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.Jwt;
import vn.hotel.booking.client.*;
import vn.hotel.booking.dto.request.BookingRequest;
import vn.hotel.booking.dto.response.RoomPrice;
import vn.hotel.booking.event.consumer.BookingConsumer;
import vn.hotel.booking.mapper.BookingMapperImpl;
import vn.hotel.booking.repository.BookingRepository;
import vn.hotel.booking.service.impl.BookingServiceImpl;
import vn.hotel.shared.AnalyticsRange;
import vn.hotel.shared.Event;
import vn.hotel.shared.Events;
import vn.hotel.shared.Stay;

@DataJpaTest(properties = "spring.datasource.url=jdbc:h2:mem:bookingflow;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE")
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class BookingPaymentFlowTest {
  @Autowired BookingRepository bookings;
  @Autowired JdbcTemplate db;
  private final ObjectMapper json = new ObjectMapper();

  @Test
  void retryAndKafkaRedeliveryReserveAndConfirmOnlyOnce() throws Exception {
    var guests = mock(GuestClient.class);
    var hotel = mock(HotelClient.class);
    var inventory = mock(AvailabilityClient.class);
    var events = new Events(db, json);
    var billing = mock(vn.hotel.booking.client.BillingClient.class);
    var service = new BookingServiceImpl(bookings, new BookingMapperImpl(), inventory, hotel, guests, events, billing);
    var consumer = new BookingConsumer(service, events);
    when(guests.ready(5L)).thenReturn(true);
    when(hotel.room(7L)).thenReturn(new RoomPrice(BigDecimal.valueOf(100001), "DELUXE", "108"));
    var today = AnalyticsRange.today();
    var stay = new Stay(7L, today, today.plusDays(1));
    var request = new BookingRequest(stay, false);
    var booking = service.create(5L, "same-request", request);
    assertEquals("108", booking.bookedNumber());
    assertEquals("DELUXE", booking.bookedType());
    assertEquals(java.util.Set.of(5L), bookings.customerIdsForBookings(java.util.List.of(booking.id(), "missing")));
    assertEquals("PENDING", booking.state());
    assertEquals(booking.id(), service.create(5L, "same-request", request).id());
    verify(inventory).hold(booking.id(), stay);

    var created = events.read(db.queryForObject(
        "select payload from outbox where entity_id=? and topic='booking.created'", String.class, booking.id()));
    assertEquals(booking.created().toEpochSecond() + 900, created.holdUntil());
    assertEquals(100001, created.amount());
    var paid = Event.of(created.id(), created.owner(), created.revision(), 30001, false)
        .withHoldUntil(created.holdUntil());
    String payload = json.writeValueAsString(paid);
    assertThrows(IllegalArgumentException.class, () -> consumer.receive(
        new ConsumerRecord<>("payment.failed", 0, 1L, booking.id(), payload)));
    assertThrows(IllegalArgumentException.class, () -> consumer.receive(
        new ConsumerRecord<>("payment.succeeded", 0, 2L, "other-booking", payload)));
    verify(inventory, never()).confirm(anyString());

    var message = new ConsumerRecord<>("payment.succeeded", 0, 3L, booking.id(), payload);
    consumer.receive(message);
    consumer.receive(message);
    bookings.flush();
    verify(inventory, times(1)).confirm(booking.id());
    assertEquals("CONFIRMED", db.queryForObject("select state from bookings where id=?", String.class, booking.id()));
    assertEquals(1, db.queryForObject(
        "select count(*) from outbox where entity_id=? and topic='booking.confirmed'", Integer.class, booking.id()));
    var stored = bookings.findById(booking.id()).orElseThrow();
    assertEquals("DELUXE", stored.getBookedType());
    assertEquals("108", stored.getBookedNumber());
    assertNull(stored.getCheckedOutOn());
    service.checkIn(staff(), booking.id());
    when(billing.freeze(booking.id(), stored.getTotal())).thenReturn(false)
        .thenThrow(new IllegalStateException("unavailable")).thenReturn(true);
    assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> service.checkOut(staff(), booking.id()));
    assertThrows(IllegalStateException.class, () -> service.checkOut(staff(), booking.id()));
    verify(inventory, never()).release(booking.id());
    assertEquals("CHECKED_IN", stored.getState());
    verify(hotel, never()).requestCleaning(anyLong(), anyString());
    service.checkOut(staff(), booking.id());
    var order = org.mockito.Mockito.inOrder(hotel, inventory);
    order.verify(hotel).requestCleaning(7L, booking.id());
    order.verify(inventory).release(booking.id());
    assertEquals(today, stored.getCheckedInOn());
    var checkout = events.read(db.queryForObject(
        "select payload from outbox where entity_id=? and topic='booking.checked-out'", String.class, booking.id()));
    assertEquals(stored.getCheckedOutOn(), Instant.ofEpochSecond(checkout.checkedOutAt())
        .atZone(AnalyticsRange.ZONE).toLocalDate());
  }

  private Jwt staff() {
    return Jwt.withTokenValue("test").header("alg", "none")
        .subject("2").claim("role", "ADMIN").build();
  }
}
