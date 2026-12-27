package vn.hotel.hotel.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import org.hibernate.SessionFactory;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.server.ResponseStatusException;
import vn.hotel.hotel.controller.RoomAnalyticsController;
import vn.hotel.hotel.dto.request.RoomCreateRequest;
import vn.hotel.hotel.dto.request.RoomStatusRequest;
import vn.hotel.hotel.enums.RoomStatus;
import vn.hotel.hotel.repository.RoomAnalyticsRepository;
import vn.hotel.shared.AnalyticsRange;
import vn.hotel.hotel.mapper.RoomMapperImpl;
import vn.hotel.hotel.messaging.RoomUsageCheck;
import vn.hotel.hotel.repository.RoomRepository;
import vn.hotel.hotel.repository.RoomTypeRepository;
import vn.hotel.hotel.service.impl.RoomServiceImpl;

@DataJpaTest(
    properties =
        "spring.datasource.url=jdbc:h2:mem:room_service;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE")
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class RoomServiceImplTest {
  private final RoomService service;
  @Autowired EntityManager entityManager;
  @Autowired JdbcTemplate db;

  @Autowired
  RoomServiceImplTest(RoomRepository repository, RoomTypeRepository types) {
    service =
        new RoomServiceImpl(repository, types, new RoomMapperImpl(), mock(RoomUsageCheck.class));
  }

  @Test
  void checkoutBlocksRoomUntilCleaningIsComplete() {
    var desk = Jwt.withTokenValue("test").subject("2").header("alg", "none").claim("role", "RECEPTIONIST").build();
    var admin = Jwt.withTokenValue("test").subject("1").header("alg", "none").claim("role", "ADMIN").build();
    var room = service.create(admin, new RoomCreateRequest("708", 7, "STANDARD", null));
    service.requestCleaning(room.id(), "checkout-1");
    service.requestCleaning(room.id(), "checkout-1");
    assertEquals(RoomStatus.CLEANING, service.detail(desk, room.id()).status());
    assertTrue(service.activeRooms(null).stream().noneMatch(r -> r.id().equals(room.id())));
    service.changeStatus(desk, room.id(), new RoomStatusRequest(RoomStatus.ACTIVE));
    service.requestCleaning(room.id(), "checkout-1");
    assertEquals(RoomStatus.ACTIVE, service.bookableRoom(room.id()).status());
    assertEquals(1, db.queryForObject("select count(*) from checkout_cleaning where room_id=?",
        Integer.class, room.id()));
    service.requestCleaning(room.id(), "checkout-2");
    assertEquals(RoomStatus.CLEANING, service.detail(desk, room.id()).status());
  }

  @Test
  void actualCapacityTracksMaintenanceReopeningAndSoftDeletion() {
    var admin = Jwt.withTokenValue("test").subject("1").header("alg", "none").claim("role", "ADMIN").build();
    var customer = Jwt.withTokenValue("test").subject("2").header("alg", "none").claim("role", "CUSTOMER").build();
    var today = AnalyticsRange.today();
    var reports = new RoomAnalyticsRepository(db);
    var controller = new RoomAnalyticsController(reports);
    assertEquals(403, assertThrows(ResponseStatusException.class,
        () -> controller.summary(customer, today, today)).getStatusCode().value());
    var range = new AnalyticsRange(today, today);
    var before = reports.summary(range);
    assertEquals(1, before.nights().size());
    assertEquals(before.active(), before.nights().getFirst().available());
    var room = service.create(admin, new RoomCreateRequest("701", 7, "STANDARD", null));
    assertEquals(before.active()+1, reports.summary(range).nights().getFirst().available());
    service.changeStatus(admin, room.id(), new RoomStatusRequest(RoomStatus.MAINTENANCE));
    assertEquals(before.active(), reports.summary(range).nights().getFirst().available());
    assertEquals(before.maintenance()+1, reports.summary(range).maintenance());
    service.changeStatus(admin, room.id(), new RoomStatusRequest(RoomStatus.ACTIVE));
    assertTrue(reports.activeRoomIds().contains(room.id()));
    service.delete(admin, room.id());
    entityManager.flush();
    assertFalse(reports.activeRoomIds().contains(room.id()));
    assertEquals(before, reports.summary(range));
  }

  @Test
  void rangeStartsWithAllEarlierCapacityChangesAndRetainsMaintenanceNights() {
    var today = AnalyticsRange.today();
    db.update("insert into capacity_changes values (?,3),(?,-1),(?,1)",
        today.minusDays(50), today.minusDays(5), today.minusDays(3));
    var result = new RoomAnalyticsRepository(db)
        .summary(new AnalyticsRange(today.minusDays(5), today.minusDays(2)));
    assertEquals(java.util.List.of(3L,3L,3L,3L,2L,2L,3L,3L),
        result.nights().stream().map(n -> n.available()).toList());
  }

  @Test
  void includesRoomAtExactLimit() {
    var result = service.activeRooms(BigDecimal.valueOf(300000));
    assertEquals(1, result.size());
    assertEquals("102", result.getFirst().roomNumber());
  }

  @Test
  void noLimitReturnsAllActiveRooms() {
    assertEquals(2, service.activeRooms(null).size());
  }

  @Test
  void fetchesBothRoomTypesInOneQuery() {
    var statistics = entityManager.getEntityManagerFactory()
        .unwrap(SessionFactory.class).getStatistics();
    boolean enabled = statistics.isStatisticsEnabled();
    try {
      statistics.setStatisticsEnabled(true);
      entityManager.clear();
      long before = statistics.getPrepareStatementCount();
      var result = service.activeRooms(null);
      assertEquals("DELUXE", result.getFirst().roomType());
      assertEquals("STANDARD", result.getLast().roomType());
      assertEquals(1L, statistics.getPrepareStatementCount() - before);
    } finally {
      statistics.setStatisticsEnabled(enabled);
    }
  }

  @Test
  void rejectsNegativePriceBeforeQuery() {
    var repository = mock(RoomRepository.class);
    var target =
        new RoomServiceImpl(
            repository, mock(RoomTypeRepository.class), new RoomMapperImpl(), mock(RoomUsageCheck.class));
    assertThrows(IllegalArgumentException.class, () -> target.activeRooms(BigDecimal.valueOf(-1)));
    verifyNoInteractions(repository);
  }
}
