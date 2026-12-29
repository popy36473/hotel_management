package vn.hotel.booking;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import vn.hotel.booking.client.*;
import vn.hotel.booking.mapper.BookingMapperImpl;
import vn.hotel.booking.messaging.RoomUsageListener;
import vn.hotel.booking.repository.BookingRepository;
import vn.hotel.booking.scheduler.CheckoutRecovery;
import vn.hotel.booking.service.BookingService;
import vn.hotel.booking.service.impl.BookingServiceImpl;
import vn.hotel.shared.AnalyticsRange;
import vn.hotel.shared.Events;
import vn.hotel.shared.RoomUsage;

@DataJpaTest(properties = "spring.datasource.url=jdbc:h2:mem:recovery;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE")
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({BookingServiceImpl.class, BookingMapperImpl.class, Events.class, ObjectMapper.class})
// Calls must commit or roll back independently, just as they would after a process restart.
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class CheckoutRecoveryTest {
  @Autowired BookingService service;
  @Autowired JdbcTemplate db;
  @Autowired BookingRepository bookings;
  @MockitoBean BillingClient billing;
  @MockitoBean HotelClient hotel;
  @MockitoBean AvailabilityClient inventory;
  @MockitoBean GuestClient guests;
  private final LocalDate today = AnalyticsRange.today();
  private final Jwt desk = user("RECEPTIONIST");

  private static Jwt user(String role) {
    return Jwt.withTokenValue("test").header("alg", "none").subject("1").claim("role", role).build();
  }

  private String stay(long room, String state, LocalDate arrival) {
    String id = UUID.randomUUID().toString();
    db.update("""
        insert into bookings(id,customer,room_id,state,arrival,departure,total,rev,rate,request_key)
        values(?,1,?,?,?,?,500000,3,500000,?)
        """, id, room, state, arrival, arrival.plusDays(1), id);
    return id;
  }

  @AfterEach
  void clearFixtures() {
    db.update("delete from outbox");
    db.update("delete from bookings");
  }

  private int published(String id) {
    return db.queryForObject("select count(*) from outbox where entity_id=? and topic='booking.checked-out'",
        Integer.class, id);
  }

  @Test
  void debtRequiresAdminAndSurvivesRestartAfterLostFreezeResponse() {
    var id = stay(19, "CHECKED_IN", today);
    var debt = new vn.hotel.booking.dto.request.DebtCheckout("network outage", java.math.BigDecimal.valueOf(350000));
    assertEquals(403, assertThrows(ResponseStatusException.class,
        () -> service.checkOutDebt(desk,id,"debt-key",debt)).getStatusCode().value());
    verifyNoInteractions(billing,hotel,inventory);
    var instruction = new BillingClient.Debt(1,19,500000,350000,1,"network outage","debt-key");
    when(billing.freezeDebt(id,instruction)).thenThrow(new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE))
        .thenReturn(true);
    assertThrows(ResponseStatusException.class, () -> service.checkOutDebt(user("ADMIN"),id,"debt-key",debt));
    when(billing.pendingCheckouts("")).thenReturn(List.of(id));
    when(billing.frozenDebt(id,500000)).thenReturn(true);
    new CheckoutRecovery(billing, service).retry();
    service.checkOutDebt(user("ADMIN"),id,"debt-key",debt);
    assertEquals("CHECKED_OUT", service.detail(desk,id).state());
    verify(hotel).requestCleaning(19L,id);
    verify(inventory).release(id);
    assertEquals(1,published(id));
  }

  @Test
  void adminCanReleaseRoomWithConfirmedDebt() {
    var id = stay(20,"CHECKED_IN",today);
    var invalid = new vn.hotel.booking.dto.request.DebtCheckout("   ",java.math.BigDecimal.valueOf(350000));
    assertThrows(ResponseStatusException.class, () -> service.checkOutDebt(user("ADMIN"),id,"debt-key",invalid));
    verifyNoInteractions(billing);
    var debt = new vn.hotel.booking.dto.request.DebtCheckout("payOS", java.math.BigDecimal.valueOf(350000));
    when(billing.freezeDebt(eq(id),any())).thenReturn(true);
    service.checkOutDebt(user("ADMIN"),id,"debt-key",debt);
    assertEquals("CHECKED_OUT",service.detail(desk,id).state());
    assertEquals(1,published(id));
    verify(hotel).requestCleaning(20L,id);
    verify(inventory).release(id);
  }

  @ParameterizedTest
  @ValueSource(strings = {"freeze-response", "cleaning", "release"})
  void resumesOnlyAfterBillingHasDurablyFrozenTheInvoice(String failedStep) {
    var id = stay(7, "CHECKED_IN", today);
    var outage = new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
    when(billing.freeze(id, 500000)).thenReturn(true);
    switch (failedStep) {
      case "freeze-response" -> when(billing.freeze(id, 500000)).thenThrow(outage).thenReturn(true);
      case "cleaning" -> doThrow(outage).doNothing().when(hotel).requestCleaning(7L, id);
      case "release" -> doThrow(outage).doNothing().when(inventory).release(id);
    }
    assertThrows(ResponseStatusException.class, () -> service.checkOut(desk, id));
    assertEquals("CHECKED_IN", service.detail(desk, id).state());
    assertEquals(0, published(id));
    if (!"release".equals(failedStep)) verifyNoInteractions(inventory);
    if ("freeze-response".equals(failedStep)) verifyNoInteractions(hotel);

    when(billing.pendingCheckouts("")).thenReturn(List.of(id));
    new CheckoutRecovery(billing, service).retry();
    assertEquals("CHECKED_OUT", service.detail(desk, id).state());
    assertEquals(4, service.detail(desk, id).rev());
    verify(inventory, times("release".equals(failedStep) ? 2 : 1)).release(id);
    clearInvocations(inventory, hotel, billing);
    new CheckoutRecovery(billing, service).retry();
    service.checkOut(desk, id);
    verifyNoInteractions(inventory, hotel);
    verify(billing, never()).freeze(anyString(), anyLong());
    assertEquals(1, published(id));
  }

  @Test
  void blockedBalanceCannotReleaseNightsOrHoldUpOtherCheckouts() {
    String blocked = stay(7, "CHECKED_IN", today);
    String paid = stay(8, "CHECKED_IN", today);
    when(billing.pendingCheckouts("")).thenReturn(List.of(blocked, paid));
    when(billing.freeze(blocked, 500000)).thenThrow(new ResponseStatusException(HttpStatus.CONFLICT));
    when(billing.freeze(paid, 500000)).thenReturn(true);
    var recovery = new CheckoutRecovery(billing, service);
    recovery.retry();
    recovery.retry();
    verify(billing).pendingCheckouts(paid);
    verify(inventory, never()).release(blocked);
    verify(hotel, never()).requestCleaning(7L, blocked);
    assertEquals(0, published(blocked));
    assertEquals(1, published(paid));
  }

  @Test
  void manualAndScheduledCheckoutSerializeOnTheSameBooking() throws Exception {
    var id = stay(7, "CHECKED_IN", today);
    var locked = new CountDownLatch(1);
    var proceed = new CountDownLatch(1);
    when(billing.freeze(id, 500000)).thenAnswer(call -> {
      locked.countDown();
      return proceed.await(5, TimeUnit.SECONDS);
    });
    try (var workers = Executors.newFixedThreadPool(2)) {
      var manual = workers.submit(() -> service.checkOut(desk, id));
      assertTrue(locked.await(5, TimeUnit.SECONDS));
      var retry = workers.submit(() -> service.resumeFrozenCheckout(id));
      proceed.countDown();
      manual.get(10, TimeUnit.SECONDS);
      retry.get(10, TimeUnit.SECONDS);
    }
    assertEquals(1, published(id));
    verify(hotel).requestCleaning(7L, id);
    verify(inventory).release(id);
  }

  @Test
  @SuppressWarnings("unchecked")
  void aStatusChangeCannotSlipBetweenRoomValidationAndCheckInCommit() throws Exception {
    var id = stay(7, "CONFIRMED", today);
    var validating = new CountDownLatch(1);
    var proceed = new CountDownLatch(1);
    when(hotel.room(7L)).thenAnswer(call -> {
      validating.countDown();
      if (!proceed.await(8, TimeUnit.SECONDS)) throw new IllegalStateException("test timed out");
      return new vn.hotel.booking.dto.response.RoomPrice(java.math.BigDecimal.valueOf(500000));
    });
    KafkaTemplate<String, String> kafka = mock(KafkaTemplate.class);
    var listener = new RoomUsageListener(bookings, kafka);
    String key = RoomUsage.OCCUPANCY + UUID.randomUUID();
    try (var executor = Executors.newSingleThreadExecutor()) {
      var checkIn = executor.submit(() -> service.checkIn(desk, id));
      try {
        assertTrue(validating.await(5, TimeUnit.SECONDS));
        listener.check(new ConsumerRecord<>(RoomUsage.QUERY, 0, 0, key, "7"));
        verify(kafka).send(RoomUsage.BOOKINGS, key, RoomUsage.BUSY);
      } finally {
        proceed.countDown();
      }
      checkIn.get(10, TimeUnit.SECONDS);
    }
    assertEquals("CHECKED_IN", service.detail(desk, id).state());
  }

  @Test
  void deskIncludesOverstaysButExcludesHistoryAndFutureGuests() {
    String old = stay(7, "CHECKED_IN", today.minusDays(2));
    String next = stay(7, "CONFIRMED", today);
    stay(8, "CHECKED_OUT", today);
    stay(9, "CONFIRMED", today.plusDays(1));
    stay(10, "CANCELLED", today);
    var rows = service.deskStays(desk);
    assertEquals(2, rows.size());
    assertTrue(rows.stream().anyMatch(r -> old.equals(r.id())));
    assertTrue(rows.stream().anyMatch(r -> next.equals(r.id())));
    assertEquals(403, assertThrows(ResponseStatusException.class,
        () -> service.deskStays(user("CUSTOMER"))).getStatusCode().value());
    assertEquals(409, assertThrows(ResponseStatusException.class,
        () -> service.checkIn(desk, next)).getStatusCode().value());
    verifyNoInteractions(hotel);
    assertEquals("CONFIRMED", service.detail(desk, next).state());
  }

  @Test
  void checkInRequiresAnActiveRoomEvenWithAPaidReservation() {
    String id = stay(7, "CONFIRMED", today);
    when(hotel.room(7L)).thenThrow(new ResponseStatusException(HttpStatus.NOT_FOUND));
    assertEquals(409, assertThrows(ResponseStatusException.class,
        () -> service.checkIn(desk, id)).getStatusCode().value());
    assertEquals("CONFIRMED", service.detail(desk, id).state());
    assertEquals(0, db.queryForObject("select count(*) from outbox", Integer.class));
  }
}
