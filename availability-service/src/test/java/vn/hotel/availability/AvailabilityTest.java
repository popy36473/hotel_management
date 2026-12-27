package vn.hotel.availability;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.math.BigDecimal;
import java.time.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.Transactional;
import vn.hotel.availability.client.HotelClient;
import vn.hotel.availability.dto.response.RoomResponse;
import vn.hotel.availability.repository.HoldRepository;
import vn.hotel.availability.repository.NightRepository;
import vn.hotel.availability.service.AvailabilityService;
import vn.hotel.shared.Stay;
import vn.hotel.shared.exception.BusinessException;

@SpringBootTest(
    properties = {
      "eureka.client.enabled=false",
      "spring.cloud.discovery.enabled=false",
      "spring.kafka.listener.auto-startup=false",
      "spring.datasource.url=jdbc:h2:mem:availability_test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE"
    })
@Transactional
class AvailabilityTest {
  @Autowired AvailabilityService service;
  @Autowired HoldRepository holds;
  @Autowired NightRepository nights;
  @MockitoBean HotelClient hotel;

  final LocalDate today = LocalDate.now();
  final Stay stay = new Stay(1L, today, today.plusDays(2));

  private RoomResponse room(String status) {
    return new RoomResponse(
        1L, "101", 1, "DELUXE", BigDecimal.valueOf(500000), 2, status, null, "WiFi");
  }

  @Test
  void dashboardSnapshotDistinguishesExpiredAndConfirmedHolds() {
    when(hotel.room(1L)).thenReturn(room("ACTIVE"));
    service.hold("held", stay);
    var now = OffsetDateTime.now();
    assertFalse(nights.blocks(today, now).getFirst().confirmed());
    assertTrue(nights.blocks(today, now.plusHours(1)).isEmpty());
    service.confirm("held");
    assertTrue(nights.blocks(today, now.plusHours(1)).getFirst().confirmed());
    assertTrue(nights.blocks(stay.departure(), now).isEmpty());
    service.release("held");
    assertTrue(nights.blocks(today, now).isEmpty());
  }

  @Test
  void holdBlocksOverlap() {
    when(hotel.room(1L)).thenReturn(room("ACTIVE"));
    service.hold("B1", stay);
    assertTrue(holds.hasActiveHold(1L, OffsetDateTime.now()));
    assertFalse(holds.hasActiveHold(1L, OffsetDateTime.now().plusHours(1)));
    assertThrows(DataIntegrityViolationException.class, () -> service.hold("B2", stay));
  }

  @Test
  void confirmedStayAndRelease() {
    when(hotel.room(1L)).thenReturn(room("ACTIVE"));
    when(hotel.all()).thenReturn(java.util.List.of(room("ACTIVE"), room("CLEANING")));
    service.hold("B1", stay);
    service.confirm("B1");
    assertTrue(holds.hasActiveHold(1L, OffsetDateTime.now().plusHours(1)));
    assertTrue(service.search(today, today.plusDays(1), 2, null).isEmpty());
    service.release("B1");
    assertFalse(holds.hasActiveHold(1L, OffsetDateTime.now()));
    assertEquals(1, service.search(today, today.plusDays(1), 2, "Deluxe").size());
  }

  @Test
  void noNewHoldForMaintenance() {
    when(hotel.room(1L)).thenReturn(room("MAINTENANCE"));
    assertThrows(BusinessException.class, () -> service.hold("B1", stay));
    assertTrue(holds.findAll().isEmpty());
  }
}
