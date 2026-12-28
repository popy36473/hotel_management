package vn.hotel.billing;

import static org.junit.jupiter.api.Assertions.*;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.jdbc.JdbcTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.server.ResponseStatusException;
import vn.hotel.billing.controller.InvoiceAnalyticsController;
import vn.hotel.billing.repository.InvoiceAnalyticsRepository;
import vn.hotel.shared.AnalyticsRange;

// H2 uses the session time zone when casting a timestamp with time zone to DATE.
@JdbcTest(properties = "spring.datasource.url=jdbc:h2:mem:moneyreport;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;TIME ZONE=Asia/Ho_Chi_Minh")
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class InvoiceAnalyticsTest {
  @Autowired JdbcTemplate db;
  private final LocalDate day = AnalyticsRange.today();
  private final AnalyticsRange range = new AnalyticsRange(day, day);
  private final OffsetDateTime midnight = day.atStartOfDay(AnalyticsRange.ZONE).toOffsetDateTime();

  private void sale(int id, String state, LocalDate checkout, String payment, long amount, OffsetDateTime paid) {
    db.update("""
        insert into invoices(booking_id, customer, room_total, extras, state, rev, checked_out_on)
        values (?,1,1000000,50000,?,4,?)
        """, "b" + id, state, checkout);
    db.update("""
        insert into booking_deposits(order_code, booking_id, amount, status, expires_at, version, credited_at)
        values (?,?,?,?,9999999999,1,?)
        """, id, "b" + id, amount, payment, paid);
  }

  @Test
  void completedStaysAndPaymentsAreIndependentAndRefundsNeverBecomeSales() {
    sale(1, "BALANCE_DUE", day, "PAID", 250000, midnight.minusSeconds(1));
    sale(2, "SETTLED", day, "PAID", 1050000, midnight);
    sale(3, "DEPOSIT_PAID", null, "PAID", 300000, midnight.plusSeconds(1));
    sale(4, "REFUND_PENDING", null, "REVIEW", 300000, null);
    sale(5, "VOID", null, "EXPIRED", 300000, null);
    sale(6, "AWAITING_DEPOSIT", null, "WAITING", 300000, null);
    sale(7, "REFUND_PENDING", day, "PAID", 1200000, range.end());
    sale(8, "DEPOSIT_PAID", null, "PAID", 180000, null);
    sale(9, "SETTLED", null, "REVIEW", 300000, null);
    db.update("insert into charges(id,booking_id,label,amount) values ('1','b1','coffee',30000),('2','b1','water',20000)");
    var data = new InvoiceAnalyticsRepository(db).summary(range);
    assertEquals(1, data.revenue().size());
    assertEquals("3000000", data.revenue().getFirst().rooms());
    assertEquals("150000", data.revenue().getFirst().services());
    assertEquals("800000", data.revenue().getFirst().due());
    assertEquals(2, data.collections().size());
    assertEquals("250000", data.collections().getFirst().amount());
    assertEquals("1350000", data.collections().getLast().amount());
    assertEquals(2, data.latest().size());
    assertEquals("b3", data.latest().getFirst().bookingId());
    assertEquals("b1", data.outstanding().getFirst().bookingId());
    assertEquals("800000", data.outstanding().getFirst().due());
    assertEquals(1, data.history().undatedPayments());
    assertEquals("180000", data.history().undatedPaid());
    assertEquals(1, data.history().undatedCheckouts());
    assertEquals(3, data.history().awaitingReview());
  }

  @Test
  void cancellingAfterCreditDoesNotInventARefundOrRevenue() {
    sale(1, "REFUND_PENDING", null, "REVIEW", 285000, midnight);
    sale(2, "REFUND_PENDING", null, "REVIEW", 300000, null);
    var data = new InvoiceAnalyticsRepository(db).summary(range);
    assertTrue(data.revenue().isEmpty());
    assertEquals(1, data.latest().size());
    assertTrue(data.latest().getFirst().underReview());
    assertEquals("285000", data.collections().getFirst().amount());
    assertTrue(data.outstanding().isEmpty());
  }

  @Test
  void aggregatedVndExceedsSafeIntegerAndLongWithoutRounding() {
    for (int i = 1; i <= 10; i++) {
      sale(i, "BALANCE_DUE", day, "PAID", 300000, midnight);
    }
    db.update("update invoices set room_total=1000000000000000000");
    var data = new InvoiceAnalyticsRepository(db).summary(range);
    assertEquals("10000000000000000000", data.revenue().getFirst().rooms());
    assertEquals("9999999999997500000", data.revenue().getFirst().due());
    assertEquals(5, data.latest().size());
    assertEquals(5, data.outstanding().size());
    assertEquals("3000000", data.collections().getFirst().amount());
  }

  @Test
  void emptyReportAndAdminOnly() {
    var reports = new InvoiceAnalyticsRepository(db);
    var data = reports.summary(range);
    assertTrue(data.latest().isEmpty());
    assertTrue(data.outstanding().isEmpty());
    assertTrue(data.collections().isEmpty());
    assertTrue(data.revenue().isEmpty());
    assertEquals("0", data.history().undatedPaid());
    var controller = new InvoiceAnalyticsController(reports);
    for (var role : new String[]{"CUSTOMER", "RECEPTIONIST"}) {
      var user = Jwt.withTokenValue("test").subject("2").header("alg", "none").claim("role", role).build();
      assertEquals(403, assertThrows(ResponseStatusException.class,
          () -> controller.summary(user, day, day)).getStatusCode().value());
    }
  }
}
