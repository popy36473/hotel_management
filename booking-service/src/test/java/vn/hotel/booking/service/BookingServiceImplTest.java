package vn.hotel.booking.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.server.ResponseStatusException;
import vn.hotel.booking.client.*;
import vn.hotel.booking.dto.request.BookingRequest;
import vn.hotel.booking.dto.response.RoomPrice;
import vn.hotel.booking.entity.Booking;
import vn.hotel.booking.dto.request.Cancellation;
import vn.hotel.booking.mapper.BookingMapperImpl;
import vn.hotel.booking.repository.BookingRepository;
import vn.hotel.booking.service.impl.BookingServiceImpl;
import vn.hotel.shared.Event;
import vn.hotel.shared.Events;
import vn.hotel.shared.Stay;

class BookingServiceImplTest {
  private final BookingRepository bookings = mock(BookingRepository.class);
  private final AvailabilityClient inventory = mock(AvailabilityClient.class);
  private final Events events = mock(Events.class);
  private final HotelClient hotel = mock(HotelClient.class);
  private final GuestClient guests = mock(GuestClient.class);
  private final BillingClient billing = mock(BillingClient.class);
  private final BookingService service =
      new BookingServiceImpl(bookings, new BookingMapperImpl(), inventory, hotel, guests, events, billing);
  private final Jwt user =
      Jwt.withTokenValue("test")
          .header("alg", "none")
          .subject("1")
          .claim("role", "CUSTOMER")
          .build();

  @Test
  void savesOriginalRateForDateChanges() {
    var today = LocalDate.now();
    var stay = new Stay(7L, today, today.plusDays(2));
    when(guests.ready(1L)).thenReturn(true);
    when(hotel.room(7L)).thenReturn(new RoomPrice(BigDecimal.valueOf(500000)));
    var response = service.create(1L, "key", new BookingRequest(stay, false));
    assertEquals(7L, response.roomId());
    assertEquals(1000000, response.total());
    var existing = arrange(1L, "CONFIRMED");
    existing.setRoomId(7L);
    existing.setRate(response.rate());
    when(hotel.room(7L)).thenReturn(new RoomPrice(BigDecimal.valueOf(700000)));
    service.edit(user, "B1", new Stay(7L, today, today.plusDays(3)));
    assertEquals(1500000, existing.getTotal());
  }

  @Test
  void confirmedBookingAndCheckoutKeepOriginalAmountAfterTypePriceChange() {
    var today = vn.hotel.shared.AnalyticsRange.today();
    var stay = new Stay(7L, today, today.plusDays(2));
    when(guests.ready(1L)).thenReturn(true);
    when(hotel.room(7L)).thenReturn(new RoomPrice(BigDecimal.valueOf(300000)));
    var created = service.create(1L, "old", new BookingRequest(stay, false));
    var saved = org.mockito.ArgumentCaptor.forClass(Booking.class);
    verify(bookings).saveAndFlush(saved.capture());
    var booking = saved.getValue();
    when(bookings.findLockedById(created.id())).thenReturn(Optional.of(booking));
    when(bookings.findById(created.id())).thenReturn(Optional.of(booking));
    var paid = Event.of(created.id(), 1L, 1, 180000, false)
        .withHoldUntil(created.created().plusMinutes(15).toEpochSecond());
    when(events.first(paid)).thenReturn(true);
    service.payment(paid);
    assertEquals("CONFIRMED", booking.getState());

    when(hotel.room(7L)).thenReturn(new RoomPrice(BigDecimal.valueOf(350000)));
    var desk = Jwt.withTokenValue("desk").header("alg", "none")
        .subject("2").claim("role", "RECEPTIONIST").build();
    service.checkIn(desk, created.id());
    when(billing.freeze(created.id(), created.total())).thenReturn(true);
    service.checkOut(desk, created.id());
    var previous = service.detail(user, created.id());
    assertEquals(300000, previous.rate());
    assertEquals(600000, previous.total());
    verify(events).send(eq("booking.checked-out"), argThat(event -> event.amount() == 600000));
    var next = service.create(1L, "new", new BookingRequest(stay, false));
    assertEquals(350000, next.rate());
    assertEquals(700000, next.total());
  }

  @Test
  void releasesIfRoomClosedDuringHold() {
    var today = LocalDate.now();
    when(guests.ready(1L)).thenReturn(true);
    when(hotel.room(7L))
        .thenReturn(new RoomPrice(BigDecimal.valueOf(500000)))
        .thenThrow(new ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND));
    var request = new BookingRequest(new Stay(7L, today, today.plusDays(1)), false);
    assertThrows(ResponseStatusException.class, () -> service.create(1L, "key", request));
    verify(inventory).release(anyString());
    verifyNoInteractions(events);
  }

  private Booking arrange(Long owner, String state) {
    Booking booking = new Booking();
    booking.setId("B1");
    booking.setCustomer(owner);
    booking.setState(state);
    when(bookings.findLockedById("B1")).thenReturn(Optional.of(booking));
    return booking;
  }

  @Test
  void latePaymentExpiresInsteadOfConfirmingEvenBeforeTheExpiryJob() {
    var b = arrange(1L, "PENDING");
    b.setCreated(java.time.OffsetDateTime.now().minusMinutes(16));
    b.setTotal(100000);
    b.setRev(1);
    var payment = Event.of("B1", 1L, 1, 30000, false)
        .withHoldUntil(b.getCreated().plusMinutes(15).toEpochSecond());
    when(events.first(payment)).thenReturn(true);
    service.payment(payment);
    assertEquals("EXPIRED", b.getState());
    verify(inventory, never()).confirm(anyString());
    verify(inventory).release("B1");
    verify(events).send(eq("booking.cancelled"), any());
  }

  @Test
  void paymentForAnotherOwnerCannotConfirmTheBooking() {
    var b = arrange(1L, "PENDING");
    b.setCreated(java.time.OffsetDateTime.now());
    b.setTotal(100000);
    b.setRev(1);
    var payment = Event.of("B1", 2L, 1, 30000, false)
        .withHoldUntil(b.getCreated().plusMinutes(15).toEpochSecond());
    when(events.first(payment)).thenReturn(true);
    service.payment(payment);
    assertEquals("PENDING", b.getState());
    verifyNoInteractions(inventory);
  }

  @Test
  void cancellationReleasesRoomExactlyOnce() {
    Booking booking = arrange(1L, "CONFIRMED");
    service.cancel(user, "B1");
    service.cancel(user, "B1");
    assertEquals("CANCELLED", booking.getState());
    verify(inventory).release("B1");
    verify(events).send(eq("booking.cancelled"), any());
  }

  @Test
  void cancellationKeepsTheOriginalReasonAndRejectsAStaleState() {
    Booking booking = arrange(1L, "CONFIRMED");
    assertThrows(ResponseStatusException.class, () -> service.cancel(user, "B1",
        new Cancellation("Changed plans", "PENDING")));
    verifyNoInteractions(inventory, events);
    service.cancel(user, "B1", new Cancellation("Changed plans", "CONFIRMED"));
    service.cancel(user, "B1", new Cancellation("Retry", "CONFIRMED"));
    assertEquals("Changed plans", booking.getCancellationReason());
    assertEquals(1L, booking.getCancelledBy());
    assertEquals(true, booking.getCancelledAt() != null);
    verify(inventory).release("B1");
  }

  @Test
  void cannotCancelAnotherGuestsBooking() {
    arrange(2L, "CONFIRMED");
    var error = assertThrows(ResponseStatusException.class, () -> service.cancel(user, "B1"));
    assertEquals(403, error.getStatusCode().value());
    verifyNoInteractions(inventory, events);
  }

  @Test
  void cannotCancelAfterCheckIn() {
    arrange(1L, "CHECKED_IN");
    var error = assertThrows(ResponseStatusException.class, () -> service.cancel(user, "B1"));
    assertEquals(409, error.getStatusCode().value());
    verifyNoInteractions(inventory, events);
  }
}
