package vn.hotel.billing;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static vn.hotel.billing.entity.Deposit.Status.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.UUID;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.server.ResponseStatusException;
import vn.hotel.billing.entity.Deposit;
import vn.hotel.billing.dto.request.ChargeRequest;
import vn.hotel.billing.event.consumer.BillingConsumer;
import vn.hotel.billing.mapper.InvoiceMapper;
import vn.hotel.billing.mapper.InvoiceMapperImpl;
import vn.hotel.billing.mapper.ChargeMapperImpl;
import vn.hotel.billing.payment.*;
import vn.hotel.billing.repository.*;
import vn.hotel.billing.service.impl.BillingServiceImpl;
import vn.hotel.shared.AnalyticsRange;
import vn.hotel.shared.Event;
import vn.hotel.shared.Events;

@DataJpaTest(properties = "spring.datasource.url=jdbc:h2:mem:deposits;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE")
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({InvoiceMapperImpl.class, ChargeMapperImpl.class})
class DepositTest {
  @Autowired InvoiceMapper mapper;
  @Autowired InvoiceRepository invoices;
  @Autowired DepositRepository deposits;
  @Autowired ChargeRepository charges;
  @Autowired ChargeChangeRepository changes;
  @Autowired JdbcTemplate db;
  private final PaymentProvider payos = mock(PaymentProvider.class);
  private final String id = UUID.randomUUID().toString();
  private final long expiry = Instant.now().getEpochSecond() + 900;
  private final Jwt owner = user(5);
  private FinalPaymentService finals;
  private final Jwt desk = Jwt.withTokenValue("test").header("alg","none").subject("9")
      .claim("role","RECEPTIONIST").build();
  private DepositService service;
  private BillingServiceImpl billing;
  private Deposit deposit;
  private static final String URL = "https://pay.payos.vn/web/link";

  private Jwt user(int id) {
    return Jwt.withTokenValue("test").header("alg", "none").subject(String.valueOf(id))
        .claim("role", "CUSTOMER").build();
  }

  @BeforeEach
  void prepare() throws Exception {
    var json = new ObjectMapper();
    var events = new Events(db, json);
    billing = new BillingServiceImpl(invoices, charges, changes, mapper, events, deposits,
        new DepositPolicy(30));
    finals = new FinalPaymentService(invoices, deposits, db, payos, (booking, key) -> 100001L);
    service = new DepositService(invoices, deposits, payos, events, finals);
    var created = Event.of(id, 5L, 1, 100001, false).withHoldUntil(expiry);
    var consumer = new BillingConsumer(billing, events);
    var record = new ConsumerRecord<>("booking.created", 0, 1L, id, json.writeValueAsString(created));
    consumer.receive(record);
    consumer.receive(record);
    deposits.flush();
    deposit = deposits.findByBookingId(id).orElseThrow();
    long code = deposit.getOrderCode();
    when(payos.configured()).thenReturn(true);
    when(payos.create(code, 30001, id, expiry))
        .thenReturn(new PaymentProvider.Link(code, 30001, "VND", "link", "PENDING", URL));
    when(payos.verify("valid")).thenReturn(new PaymentProvider.Receipt(
        code, 30001, "VND", "link", "transfer", true));
  }

  private int sent() {
    return db.queryForObject("select count(*) from outbox where entity_id=?", Integer.class, id);
  }

  @Test
  void invoiceIsReadableOnlyByItsCustomerAndStaff() {
    assertEquals(id, billing.invoice(owner, id).bookingId());
    assertEquals(id, billing.invoice(desk, id).bookingId());
    var denied = assertThrows(ResponseStatusException.class, () -> billing.invoice(user(6), id));
    assertEquals(HttpStatus.FORBIDDEN, denied.getStatusCode());
  }

  @Test
  void invoiceCreditsOnlyVerifiedDepositOnceAndIncludesChargesAfterCheckout() {
    var admin = Jwt.withTokenValue("test").header("alg", "none").subject("8")
        .claim("role", "ADMIN").build();
    var charge = new ChargeRequest("Laundry", 15000);
    var waiting = billing.invoice(admin, id);
    assertEquals(0, waiting.depositPaid());
    assertEquals(100001L, waiting.balanceDue());
    assertThrows(ResponseStatusException.class, () -> billing.charge(admin, id, charge));
    service.checkout(owner, id);
    assertEquals(0, billing.invoice(admin, id).depositPaid());
    assertNull(deposit.getCreditedAt());
    service.webhook("valid");
    var creditTime = deposit.getCreditedAt();
    assertNotNull(creditTime);
    service.webhook("valid");
    assertEquals(creditTime, deposit.getCreditedAt());
    assertThrows(ResponseStatusException.class, () -> billing.charge(owner, id, charge));
    billing.charge(admin, id, charge);
    var closed = Event.of(id, 5L, 4, 100001, false)
        .withCheckout(Instant.parse("2024-12-31T17:00:01Z").getEpochSecond());
    billing.handle("booking.checked-out", closed);
    billing.handle("booking.checked-out", closed);
    assertEquals("2025-01-01", invoices.findById(id).orElseThrow().getCheckedOutOn().toString());
    var invoice = billing.invoice(admin, id);
    assertEquals("BALANCE_DUE", invoice.state());
    assertEquals(115001, invoice.total());
    assertEquals(30001, invoice.depositPaid());
    assertEquals(85000L, invoice.balanceDue());
    assertEquals("Laundry", invoice.items().get(0).label());
    var payload = new ObjectMapper().valueToTree(invoice);
    assertEquals(id, payload.path("booking_id").textValue());
    assertEquals("PAID", payload.path("deposit_status").textValue());
    assertEquals(30001L, payload.path("deposit_paid").longValue());
    assertEquals(85000L, payload.path("balance_due").longValue());
    assertEquals(id, payload.path("items").get(0).path("booking_id").textValue());
    assertThrows(ResponseStatusException.class, () -> billing.charge(admin, id, charge));
  }

  @Test
  void reducedRoomTotalCanSettleOrRequireReviewWithoutNegativeBalance() {
    service.checkout(owner, id);
    service.webhook("valid");
    billing.handle("booking.updated", Event.of(id, 5L, 3, 20000, false));
    assertEquals(10001, billing.invoice(owner, id).overpayment());
    assertEquals(0L, billing.invoice(owner, id).balanceDue());
    billing.handle("booking.checked-out", Event.of(id, 5L, 5, 30001, false));
    assertEquals("SETTLED", billing.invoice(owner, id).state());
    assertEquals(0L, billing.invoice(owner, id).balanceDue());
  }

  @Test
  void initialAmountIsFrozenAndOnlyOwnerMayOpenOneLink() {
    assertEquals(30001, service.status(owner, id).amount());
    assertEquals(30, service.status(owner, id).percent());
    assertEquals(expiry, service.status(owner, id).expiresAt());
    assertEquals(WAITING, deposit.getStatus());
    assertEquals(0, sent());
    assertThrows(ResponseStatusException.class, () -> service.checkout(user(6), id));
    assertThrows(ResponseStatusException.class, () -> service.status(user(6), id));
    assertEquals(URL, service.checkout(owner, id).checkoutUrl());
    assertEquals(URL, service.checkout(owner, id).checkoutUrl());
    assertNull(service.status(owner, id).checkoutUrl());
    verify(payos, times(1)).create(deposit.getOrderCode(), 30001, id, expiry);
    assertEquals(0, sent());
  }

  @Test
  void invalidSignatureIsRejectedBeforeAnyCredit() {
    service.checkout(owner, id);
    when(payos.verify("invalid")).thenThrow(new ResponseStatusException(HttpStatus.BAD_REQUEST));
    var error = assertThrows(ResponseStatusException.class, () -> service.webhook("invalid"));
    assertEquals(400, error.getStatusCode().value());
    assertEquals(PENDING, deposit.getStatus());
    assertEquals(0, sent());
  }

  @Test
  void wrongLinkAndUnsuccessfulNotificationsCannotConfirm() {
    service.checkout(owner, id);
    long code = deposit.getOrderCode();
    for (var wrong : new PaymentProvider.Receipt[] {
        new PaymentProvider.Receipt(code, 30001, "VND", "wrong", "t", true),
        new PaymentProvider.Receipt(code, 30001, "USD", "link", "t", true),
        new PaymentProvider.Receipt(code, 30001, "VND", "link", "t", false)}) {
      when(payos.verify("wrong")).thenReturn(wrong);
      assertThrows(ResponseStatusException.class, () -> service.webhook("wrong"));
    }
    when(payos.verify("probe")).thenReturn(new PaymentProvider.Receipt(123, 30001, "VND", "link", "t", true));
    service.webhook("probe");
    assertEquals(PENDING, deposit.getStatus());
    assertEquals(0, sent());
  }

  @Test
  void signedRegistrationDoesNotRequireAnExistingBookingOrCreditAnUnrelatedDeposit() {
    when(payos.verify("registration")).thenReturn(
        new PaymentProvider.Receipt(123, 3000, "VND", "sample", null, false));
    service.webhook("registration");
    service.webhook("registration");
    verify(payos, times(2)).verify("registration");
    assertEquals(WAITING, deposit.getStatus());
    assertNull(deposit.getPaymentReference());
    assertEquals(0, sent());
  }

  @Test
  void repeatedWebhookEmitsOneOutboxRowAndCheckoutDoesNotSettleBalance() {
    service.checkout(owner, id);
    service.webhook("valid");
    deposits.flush();
    service.webhook("valid");
    assertEquals(PAID, deposit.getStatus());
    assertEquals(1, sent());
    assertEquals("payment.succeeded", db.queryForObject("select topic from outbox where entity_id=?", String.class, id));
    var paid = new Events(db, new ObjectMapper()).read(
        db.queryForObject("select payload from outbox where entity_id=?", String.class, id));
    assertEquals(id, paid.id());
    assertEquals(5L, paid.owner());
    assertEquals(1, paid.revision());
    assertEquals(30001L, paid.amount());
    assertEquals(expiry, paid.holdUntil());
    assertFalse(paid.fail());
    assertThrows(ResponseStatusException.class, () -> service.checkout(owner, id));
    billing.handle("booking.checked-out", Event.of(id, 5L, 4, 100001, false));
    assertEquals("BALANCE_DUE", invoices.findById(id).orElseThrow().getState());
  }

  @Test
  void cancelledBookingDoesNotReopenOnLatePayment() {
    service.checkout(owner, id);
    billing.handle("booking.cancelled", Event.of(id, 5L, 2, 100001, false));
    deposits.flush();
    assertTrue(deposits.due(Instant.now().getEpochSecond()).contains(id));
    when(payos.lookup(deposit.getOrderCode())).thenReturn(new PaymentProvider.Remote(
        deposit.getOrderCode(), 30001, "link", "PENDING"));
    new DepositJobs(deposits, payos, service).checkLinks();
    verify(payos).cancel("link");
    service.webhook("valid");
    assertEquals(REVIEW, deposit.getStatus());
    assertNull(deposit.getCreditedAt());
    assertEquals("REFUND_PENDING", invoices.findById(id).orElseThrow().getState());
    deposits.flush();
    var today = AnalyticsRange.today();
    var report = new InvoiceAnalyticsRepository(db).summary(new AnalyticsRange(today, today));
    assertTrue(report.collections().isEmpty());
    assertTrue(report.revenue().isEmpty());
    assertEquals(1, report.history().awaitingReview());
    assertEquals(0, sent());
  }

  @Test
  void paidDepositAfterBookingCancellationRequiresManualRefund() {
    service.checkout(owner, id);
    service.webhook("valid");
    billing.handle("booking.cancelled", Event.of(id, 5L, 2, 100001, false));
    service.webhook("valid");
    assertEquals(REVIEW, deposit.getStatus());
    assertNotNull(deposit.getCreditedAt());
    assertFalse(deposit.isCancelRequired());
    assertEquals("REFUND_PENDING", invoices.findById(id).orElseThrow().getState());
    assertEquals(0L, billing.invoice(owner, id).depositPaid());
    assertEquals(0L, billing.invoice(owner, id).balanceDue());
    deposits.flush();
    var day = deposit.getCreditedAt().atZoneSameInstant(AnalyticsRange.ZONE).toLocalDate();
    var report = new InvoiceAnalyticsRepository(db).summary(new AnalyticsRange(day, day));
    assertEquals("30001", report.collections().getFirst().amount());
    assertTrue(report.revenue().isEmpty());
    assertTrue(report.latest().getFirst().underReview());
    assertEquals(1, sent());
  }

  @Test
  void providerStatusAloneDoesNotConfirmPayment() {
    service.checkout(owner, id);
    var remote = new PaymentProvider.Remote(deposit.getOrderCode(), 30001, "link", "PAID");
    service.reconcile(id, remote, false);
    assertEquals(PENDING, deposit.getStatus());
    assertTrue(service.status(owner, id).webhookPending());
    assertThrows(ResponseStatusException.class, () -> service.checkout(owner, id));
    assertEquals(0, sent());
    billing.handle("booking.cancelled", Event.of(id, 5L, 2, 100001, false));
    service.reconcile(id, remote, false);
    var work = reconciliation();
    var link = work.queue(adminUser).cases().getFirst();
    assertEquals("DEPOSIT_LINK", link.category());
    assertFalse(link.isEligible());
    assertThrows(ResponseStatusException.class, () -> work.resolve(adminUser,id,link.caseId(),"early-key",refund(30001)));
    service.webhook("valid");
    deposits.flush();
    assertFalse(service.status(owner, id).webhookPending());
    assertEquals("DEPOSIT", work.queue(adminUser).cases().getFirst().category());
    work.resolve(adminUser,id,"DEPOSIT","late-key",refund(30001));
    deposits.flush();
    assertTrue(work.queue(adminUser).cases().isEmpty());
    var today = AnalyticsRange.today();
    var report = new InvoiceAnalyticsRepository(db).summary(new AnalyticsRange(today,today));
    assertEquals("30001", report.refunds().unallocated());
    assertEquals("0", report.refunds().net());
  }

  @Test
  void expiringBeforeTheWebhookNeedsReviewEvenBeforeSchedulerRuns() {
    service.checkout(owner, id);
    deposit.setExpiresAt(Instant.now().getEpochSecond() - 1);
    assertEquals(EXPIRED, service.status(owner, id).status());
    assertEquals("EXPIRED", billing.invoice(owner, id).depositStatus());
    assertNull(billing.invoice(owner, id).balanceDue());
    service.webhook("valid");
    assertEquals(REVIEW, deposit.getStatus());
    assertEquals(0, sent());
  }

  @Test
  void providerCancellationFailsOnceAndCannotBeMistakenForPayment() {
    service.checkout(owner, id);
    var cancelled = new PaymentProvider.Remote(deposit.getOrderCode(), 30001, "link", "CANCELLED");
    service.reconcile(id, cancelled, false);
    service.reconcile(id, cancelled, false);
    assertEquals(CANCELLED, deposit.getStatus());
    assertEquals("payment.failed", db.queryForObject("select topic from outbox where entity_id=?", String.class, id));
  }

  @Test
  void missingConfigurationAndUnsafeUrlsDoNotTriggerPayment() {
    when(payos.configured()).thenReturn(false);
    assertFalse(service.status(owner, id).paymentConfigured());
    assertThrows(ResponseStatusException.class, () -> service.checkout(owner, id));
    when(payos.configured()).thenReturn(true);
    when(payos.create(deposit.getOrderCode(), 30001, id, expiry)).thenReturn(new PaymentProvider.Link(
        deposit.getOrderCode(), 30001, "VND", "link", "PENDING", "https://example.org/"));
    assertThrows(ResponseStatusException.class, () -> service.checkout(owner, id));
    assertEquals(WAITING, deposit.getStatus());
    assertEquals(0, sent());
  }

  @Test
  void quantityChangesAreAtomicReplayableAndVisibleToTheOwner() {
    service.checkout(owner, id);
    service.webhook("valid");
    var first = new ChargeRequest("Water", 15000, 2, "add-two-waters");
    billing.charge(desk, id, first);
    billing.charge(desk, id, first);
    billing.charge(desk, id, new ChargeRequest(" Water ", 15000));
    var bill = billing.invoice(owner, id);
    assertEquals(1, bill.items().size());
    var item = bill.items().getFirst();
    assertEquals(3, item.quantity());
    assertEquals(15000, item.unitPrice());
    assertEquals(45000, item.amount());
    assertEquals(115000L, bill.balanceDue());
    billing.changeQuantity(desk, id, item.id(), 3, 2, "minus-one");
    billing.changeQuantity(desk, id, item.id(), 2, 3, "plus-again");
    billing.changeQuantity(desk, id, item.id(), 3, 2, "minus-one");
    assertEquals(45000L, billing.invoice(owner, id).extras());
    assertThrows(ResponseStatusException.class, () -> billing.changeQuantity(desk, id, item.id(), 3, 0, "minus-one"));
    assertThrows(ResponseStatusException.class, () -> billing.changeQuantity(desk, id, item.id(), 3, 0, "add-two-waters"));
    assertThrows(ResponseStatusException.class, () -> billing.changeQuantity(desk, id, item.id(), 2, 1, "old-count"));
    assertThrows(ResponseStatusException.class, () -> billing.changeQuantity(desk, id, item.id(), 3, -1, "negative"));
    assertThrows(ResponseStatusException.class, () -> billing.changeQuantity(owner, id, item.id(), 3, 0, "not-staff"));
    billing.changeQuantity(desk, id, item.id(), 3, 0, "remove-line");
    billing.changeQuantity(desk, id, item.id(), 3, 0, "remove-line");
    billing.charge(desk, id, first);
    assertEquals(0L, billing.invoice(owner, id).extras());
    assertTrue(billing.invoice(owner, id).items().isEmpty());
    assertEquals(70000L, finals.status(desk, id, false).due());
    assertEquals(0, charges.findById(item.id()).orElseThrow().getQuantity());
    changes.flush();
    assertEquals(5, db.queryForObject("select count(*) from charge_changes where charge_id=? and staff_id=9",
        Integer.class, item.id()));
  }

  @Test
  void quantityCannotCrossInvoicesOrUndercutCollectedMoney() {
    service.checkout(owner, id);
    service.webhook("valid");
    billing.charge(desk, id, new ChargeRequest("Breakfast", 25000));
    var item = billing.invoice(desk, id).items().getFirst();
    String other = UUID.randomUUID().toString();
    billing.handle("booking.created", Event.of(other, 5L, 1, 100001, false).withHoldUntil(expiry));
    invoices.findById(other).orElseThrow().setState("PAID");
    assertThrows(ResponseStatusException.class,
        () -> billing.changeQuantity(desk, other, item.id(), 1, 2, "wrong-id"));
    var invoice = invoices.findById(id).orElseThrow();
    invoice.setPendingCode(10L);
    assertThrows(ResponseStatusException.class,
        () -> billing.changeQuantity(desk, id, item.id(), 1, 2, "while-qr"));
    invoice.setPendingCode(null);
    invoice.setReviewing(true);
    assertThrows(ResponseStatusException.class,
        () -> billing.changeQuantity(desk, id, item.id(), 1, 0, "in-review"));
    invoice.setReviewing(false);
    finals.cash(desk, id, "cash-item", 95000, 95000);
    assertThrows(ResponseStatusException.class,
        () -> billing.changeQuantity(desk, id, item.id(), 1, 0, "overpaid"));
    assertTrue(finals.freeze(id, 100001));
    assertThrows(ResponseStatusException.class,
        () -> billing.changeQuantity(desk, id, item.id(), 1, 2, "after-freeze"));
    assertEquals(25000L, billing.invoice(desk, id).extras());
    assertEquals(0L, billing.invoice(desk, id).balanceDue());
  }

  @Test
  void cashAndAnalytics() {
    service.checkout(owner,id);
    service.webhook("valid");
    var charge = new ChargeRequest("Laundry",15000);
    billing.charge(desk,id,charge);
    billing.charge(desk,id,charge);
    assertEquals(85000L,finals.status(desk,id,false).due());
    assertThrows(ResponseStatusException.class, () -> finals.freeze(id,100001));
    assertFalse(finals.pendingCheckouts("").contains(id));
    assertThrows(ResponseStatusException.class, () -> finals.cash(owner,id,"cash-key",90000,85000));
    assertThrows(ResponseStatusException.class, () -> finals.cash(desk,id,"cash-key",84999,85000));
    assertThrows(ResponseStatusException.class, () -> finals.cash(desk,id,"cash-key",90000,70000));
    var result = finals.cash(desk,id,"cash-key",90000,85000);
    assertEquals(5000L,result.history().getFirst().change());
    assertEquals(0L,finals.cash(desk,id,"cash-key",90000,85000).due());
    assertFalse(finals.pendingCheckouts("").contains(id));
    assertTrue(finals.freeze(id,100001));
    assertTrue(finals.pendingCheckouts("").contains(id));
    assertFalse(finals.pendingCheckouts(id).contains(id));
    assertTrue(finals.freeze(id,100001));
    assertThrows(ResponseStatusException.class, () -> billing.charge(desk,id,new ChargeRequest("Tea",5)));
    billing.handle("booking.checked-out",Event.of(id,5L,4,100001,false).withCheckout(Instant.now().getEpochSecond()));
    invoices.flush();
    assertEquals("SETTLED",billing.invoice(owner,id).state());
    assertFalse(finals.pendingCheckouts("").contains(id));
    var day = AnalyticsRange.today();
    var report = new InvoiceAnalyticsRepository(db).summary(new AnalyticsRange(day,day));
    assertEquals("85000",report.breakdown().cash());
    assertEquals("30001",report.breakdown().payos());
    assertEquals("115001",report.collections().getFirst().amount());
  }

  private final Jwt adminUser = Jwt.withTokenValue("test").header("alg","none").subject("22")
      .claim("role", "ADMIN").build();

  private ReconciliationService reconciliation() {
    invoices.flush();
    return new ReconciliationService(db, invoices, deposits, payos, finals);
  }

  private ReconciliationService.Decision refund(long amount) {
    return new ReconciliationService.Decision("REFUND", java.math.BigDecimal.valueOf(amount),
        "BANK_TRANSFER", "OUT-2026-001", "Bank slip checked");
  }

  @Test
  void refundDetailsArePrivateAndBoundToTheProcessingAdmin() {
    byte[] key = new byte[32];
    new java.security.SecureRandom().nextBytes(key);
    var accounts = new RefundAccounts(db,invoices,new ObjectMapper(),java.util.Base64.getEncoder().encodeToString(key));
    var account = new RefundAccounts.Account("970436","00123456789","TEST CUSTOMER");
    var first = new RefundAccounts.Update(account,"",true);
    service.checkout(owner,id);
    service.webhook("valid");
    invoices.flush();
    assertThrows(ResponseStatusException.class, () -> accounts.save(owner,id,first));
    billing.handle("booking.cancelled",Event.of(id,5L,2,100001,false));
    var work = reconciliation();
    assertEquals("missing",accounts.mine(owner).getFirst().status());
    assertThrows(ResponseStatusException.class, () -> accounts.save(user(6),id,first));
    accounts.save(owner,id,first);
    var notice = accounts.mine(owner).getFirst();
    assertEquals("6789",notice.suffix());
    assertTrue(accounts.mine(user(6)).isEmpty());
    assertFalse(db.queryForObject("select encrypted from refund_accounts where booking_id=?",String.class,id)
        .contains(account.number()));
    var change = new RefundAccounts.Update(account,notice.revision(),true);
    accounts.save(owner,id,change);
    assertThrows(ResponseStatusException.class, () -> accounts.claim(desk,id));
    var recipient = accounts.claim(adminUser,id);
    assertEquals(account,recipient.account());
    assertEquals("processing",accounts.mine(owner).getFirst().status());
    assertThrows(ResponseStatusException.class, () -> accounts.save(owner,id,
        new RefundAccounts.Update(account,recipient.revision(),true)));
    assertThrows(ResponseStatusException.class, () -> work.resolve(adminUser,id,"DEPOSIT","refund-3",refund(30001)));
    accounts.release(adminUser,id,recipient.revision());
    var current = accounts.claim(adminUser,id);
    assertNotEquals(recipient.revision(),current.revision());
    var action = new ReconciliationService.Decision("REFUND",java.math.BigDecimal.valueOf(30001),
        "BANK_TRANSFER","OUT-2026-002","Checked",current.revision());
    work.resolve(adminUser,id,"DEPOSIT","refund-3",action);
    invoices.flush();
    assertTrue(work.queue(adminUser).submissions().isEmpty());
    assertEquals("done",accounts.mine(owner).getFirst().status());
    assertThrows(ResponseStatusException.class, () -> accounts.claim(adminUser,id));
  }

  @Test
  void cancellationRefundIsAuditedOnceAndNeverRestoresTheBooking() {
    service.checkout(owner, id);
    service.webhook("valid");
    billing.handle("booking.cancelled", Event.of(id, 5L, 2, 100001, false));
    var work = reconciliation();
    assertEquals(30001, work.queue(adminUser).cases().getFirst().amount());
    assertThrows(ResponseStatusException.class, () -> work.queue(owner));
    assertThrows(ResponseStatusException.class, () -> work.resolve(desk,id,"DEPOSIT","refund-1",refund(30001)));
    assertThrows(ResponseStatusException.class, () -> work.resolve(adminUser,id,"DEPOSIT","refund-1",refund(30000)));
    var saved = work.resolve(adminUser,id,"DEPOSIT","refund-1",refund(30001));
    assertEquals(saved, work.resolve(adminUser,id,"DEPOSIT","refund-1",refund(30001)));
    assertEquals(22L, saved.staffId());
    assertEquals(1, work.queue(adminUser).history().size());
    invoices.flush();
    assertThrows(ResponseStatusException.class, () -> work.resolve(adminUser,id,"DEPOSIT","refund-2",refund(30001)));
    service.webhook("valid");
    assertEquals(REFUNDED, deposit.getStatus());
    assertEquals("REFUNDED", billing.invoice(owner,id).state());
    assertEquals(0, billing.invoice(owner,id).netPaid());
    assertEquals(30001, billing.invoice(owner,id).refunded());
    assertEquals(0, finals.status(desk,id,false).due());
    assertEquals("REFUND", finals.status(desk,id,false).history().getFirst().purpose());
    assertTrue(work.queue(adminUser).cases().isEmpty());
    var today = AnalyticsRange.today();
    var report = new InvoiceAnalyticsRepository(db).summary(new AnalyticsRange(today, today));
    assertEquals("30001", report.breakdown().deposits());
    assertEquals("30001", report.refunds().allocated());
    assertEquals("0", report.refunds().net());
    assertEquals(0, report.history().awaitingReview());
  }

  @Test
  void excessThenCancellationOnlyReturnsTheRemainingDeposit() {
    service.checkout(owner, id);
    service.webhook("valid");
    billing.handle("booking.updated", Event.of(id, 5L, 2, 20000, false));
    var work = reconciliation();
    var excess = work.queue(adminUser).cases().getFirst();
    assertEquals("EXCESS", excess.category());
    work.resolve(adminUser,id,excess.caseId(),"excess-key",refund(10001));
    assertEquals(20000, billing.invoice(owner,id).netPaid());
    assertEquals(0, billing.invoice(owner,id).overpayment());
    billing.handle("booking.cancelled", Event.of(id, 5L, 3, 20000, false));
    invoices.flush();
    assertEquals(20000, work.queue(adminUser).cases().getFirst().amount());
    assertThrows(ResponseStatusException.class, () -> work.resolve(adminUser,id,"DEPOSIT","over-long",refund(30001)));
  }

  @Test
  void unexpectedDepositIsNotCreditedAndRefundDoesNotReduceCollections() {
    service.checkout(owner, id);
    var wrong = new PaymentProvider.Receipt(deposit.getOrderCode(), 30000, "VND", "link", "other", true);
    when(payos.verify("other")).thenReturn(wrong);
    service.webhook("other");
    service.webhook("other");
    var work = reconciliation();
    var item = work.queue(adminUser).cases().stream().filter(c -> c.category().equals("EXTRA_DEPOSIT"))
        .findFirst().orElseThrow();
    assertEquals(0, billing.invoice(owner,id).depositPaid());
    assertTrue(billing.invoice(owner,id).reviewing());
    work.resolve(adminUser,id,item.caseId(),"extra-key",refund(30000));
    service.webhook("other");
    invoices.flush();
    assertFalse(billing.invoice(owner,id).reviewing());
    var today = AnalyticsRange.today();
    var report = new InvoiceAnalyticsRepository(db).summary(new AnalyticsRange(today, today));
    assertEquals("30000", report.refunds().unallocated());
    assertEquals("0", report.refunds().net());
    assertTrue(report.collections().isEmpty());
  }

  @Test
  void lateTransferCanBeAppliedOnlyWithSignedWebhookMatchedAtProvider() {
    long code = qr();
    db.update("update final_payments set expires_at=1 where order_code=?",code);
    service.webhook("final");
    var work = reconciliation();
    var item = work.queue(adminUser).cases().getFirst();
    var action = new ReconciliationService.Decision("APPLY", java.math.BigDecimal.valueOf(70000),
        "PAYOS", null, "Matched transfer");
    when(payos.lookup(code)).thenReturn(new PaymentProvider.Remote(code,70000,"qr","PAID",70000L));
    assertThrows(ResponseStatusException.class, () -> work.resolve(adminUser,id,item.caseId(),"apply-ref",action));
    assertEquals(70000, finals.status(desk,id,false).due());
    when(payos.lookup(code)).thenReturn(new PaymentProvider.Remote(code,70000,"qr","PAID",70000L,
        java.util.List.of(new PaymentProvider.Transfer("ref",70000L))));
    work.resolve(adminUser,id,item.caseId(),"apply-ref",action);
    work.resolve(adminUser,id,item.caseId(),"apply-ref",action);
    service.webhook("final");
    assertTrue(work.queue(adminUser).cases().isEmpty());
    assertTrue(finals.freeze(id,100001));
    assertEquals(100001, finals.status(desk,id,false).netPaid());
  }

  @Test
  void returningAnExtraTransferAfterCashKeepsOriginalBalanceAndUnblocksCheckout() {
    long code = qr();
    when(payos.lookup(code)).thenReturn(new PaymentProvider.Remote(code,70000,"qr","CANCELLED",0L));
    finals.status(desk,id,true);
    finals.cash(desk,id,"cash-key",70000,70000);
    service.webhook("final");
    var work = reconciliation();
    var item = work.queue(adminUser).cases().getFirst();
    work.resolve(adminUser,id,item.caseId(),"refund-extra",refund(70000));
    service.webhook("final");
    assertTrue(work.queue(adminUser).cases().isEmpty());
    assertEquals(100001, billing.invoice(owner,id).netPaid());
    assertEquals(0, billing.invoice(owner,id).refunded());
    assertTrue(finals.freeze(id,100001));
  }

  @Test
  void remaining3500IsCreditedOnceOnlyAfterVerifiedWebhook() {
    service.checkout(owner,id);
    service.webhook("valid");
    invoices.findById(id).orElseThrow().setRoomTotal(5000);
    deposit.setAmount(1500);
    var payments = new FinalPaymentService(invoices,deposits,db,payos,(booking,key) -> 5000L);
    var webhook = new DepositService(invoices,deposits,payos,mock(Events.class),payments);
    var order = payments.reserve(desk,id,"desk-3500");
    assertEquals(3500,order.amount());
    assertNotEquals(deposit.getOrderCode(),order.code());
    when(payos.create(order.code(),3500,id,order.expiresAt())).thenReturn(
        new PaymentProvider.Link(order.code(),3500,"VND","final3500","PENDING",URL,"qr3500"));
    assertTrue(payments.issue(id,order));
    assertNull(payments.reserve(desk,id,"another-key"));
    assertEquals(3500,payments.status(desk,id,false).due());
    when(payos.verify("signed")).thenReturn(
        new PaymentProvider.Receipt(order.code(),3500,"VND","final3500","receipt3500",true));
    webhook.webhook("signed");
    webhook.webhook("signed");
    var balance = payments.status(desk,id,false);
    assertEquals(5000,balance.netPaid());
    assertEquals(0,balance.due());
    assertNull(balance.pending());
  }

  @Test
  void rejectedLinkReleasesBalanceForNewRequestOnly() {
    service.checkout(owner,id);
    service.webhook("valid");
    var order = finals.reserve(desk,id,"first-key");
    when(payos.create(order.code(),70000,id,order.expiresAt()))
        .thenThrow(vn.payos.exception.APIException.fromResponse(400,"01","invalid",null));
    assertFalse(finals.issue(id,order));
    assertNull(finals.status(desk,id,false).pending());
    assertNull(finals.reserve(desk,id,"first-key"));
    assertNotEquals(order.code(),finals.reserve(desk,id,"second-key").code());
  }

  @Test
  void timeoutBlocksRetryAndRecoversExistingCheckout() {
    service.checkout(owner,id);
    service.webhook("valid");
    var order = finals.reserve(desk,id,"first-key");
    long code = order.code();
    when(payos.create(code,70000,id,order.expiresAt()))
        .thenThrow(new RuntimeException(new java.net.SocketTimeoutException()));
    assertEquals(503,assertThrows(ResponseStatusException.class, () -> finals.issue(id,order))
        .getStatusCode().value());
    assertNull(finals.reserve(desk,id,"second-key"));
    String link = "a".repeat(32);
    when(payos.lookup(code)).thenReturn(new PaymentProvider.Remote(code,70001,link,"PENDING",0L),
        new PaymentProvider.Remote(code,70000,link,"PENDING",0L));
    assertEquals(409,assertThrows(ResponseStatusException.class, () -> finals.status(desk,id,true))
        .getStatusCode().value());
    assertEquals("https://pay.payos.vn/web/"+link,finals.status(desk,id,true).pending().url());
    assertNull(finals.reserve(desk,id,"third-key"));
    verify(payos).create(code,70000,id,order.expiresAt());
  }

  @Test
  void missingOrderRequiresExpiryAndLookupBeforeRelease() {
    service.checkout(owner,id);
    service.webhook("valid");
    var order = finals.reserve(desk,id,"first-key");
    when(payos.lookup(order.code())).thenThrow(
        vn.payos.exception.APIException.fromResponse(404,"01","missing",null));
    assertThrows(ResponseStatusException.class, () -> finals.status(desk,id,true));
    db.update("update final_payments set expires_at=1 where order_code=?",order.code());
    assertNull(finals.status(desk,id,true).pending());
    assertNotNull(finals.reserve(desk,id,"second-key"));
  }

  private void checkoutDebt() {
    var decision = new FinalPaymentService.Debt(5,8,100001,70000,22,"outage","debt-key");
    assertTrue(finals.freezeDebt(id,decision));
    assertTrue(finals.freezeDebt(id,decision));
    invoices.flush();
    assertTrue(finals.frozenDebt(id,100001));
    assertTrue(finals.pendingCheckouts("").contains(id));
    var event = Event.of(id,5L,4,100001,false).withCheckout(Instant.now().getEpochSecond());
    billing.handle("booking.checked-out",event);
    billing.handle("booking.checked-out",event);
    invoices.flush();
    assertFalse(finals.pendingCheckouts("").contains(id));
    assertEquals("BALANCE_DUE",billing.invoice(owner,id).state());
    assertEquals(70000,reconciliation().queue(adminUser).debts().getFirst().due());
  }

  @Test
  void debtCheckoutAndCashDoNotInventReceipts() {
    service.checkout(owner,id);
    service.webhook("valid");
    assertThrows(ResponseStatusException.class, () -> finals.freeze(id,100001));
    assertThrows(ResponseStatusException.class, () -> finals.freezeDebt(id,
        new FinalPaymentService.Debt(5,8,100001,1,22,"stale","debt-key")));
    checkoutDebt();
    assertEquals(403,assertThrows(ResponseStatusException.class, () ->
        finals.cash(desk,id,"cash-key",70000,70000)).getStatusCode().value());
    assertThrows(ResponseStatusException.class, () -> finals.reserve(desk,id,"payos-key"));
    var day = AnalyticsRange.today();
    var analytics = new InvoiceAnalyticsRepository(db);
    var period = new AnalyticsRange(day,day);
    assertEquals("30001",analytics.summary(period).refunds().net());
    finals.cash(adminUser,id,"cash-key",70000,70000);
    finals.cash(adminUser,id,"cash-key",70000,70000);
    invoices.flush();
    assertEquals("SETTLED",billing.invoice(owner,id).state());
    assertEquals("100001",analytics.summary(period).refunds().net());
    assertTrue(reconciliation().queue(adminUser).debts().isEmpty());
    assertEquals(2,reconciliation().queue(adminUser).activities().size());
  }

  @Test
  void lateVerifiedWebhookSettlesExpiredPendingDebtOnce() {
    long code = qr();
    checkoutDebt();
    db.update("update final_payments set expires_at=1 where order_code=?",code);
    assertTrue(reconciliation().queue(adminUser).debts().getFirst().blocked());
    assertThrows(ResponseStatusException.class, () -> finals.cash(adminUser,id,"cash-key",70000,70000));
    when(payos.lookup(code)).thenReturn(new PaymentProvider.Remote(code,70001,"wrong","EXPIRED",0L),
        new PaymentProvider.Remote(code,70000,"qr","PAID",70000L));
    assertThrows(ResponseStatusException.class, () -> finals.reconcile(adminUser,id,code));
    assertEquals(70000,finals.reconcile(adminUser,id,code).due());
    service.webhook("final");
    service.webhook("final");
    assertEquals(100001,finals.status(adminUser,id,false).netPaid());
    assertEquals("SETTLED",billing.invoice(owner,id).state());
  }

  @Test
  void closedZeroOrderAllowsCashThenLateTransferNeedsRefund() {
    long code = qr();
    checkoutDebt();
    when(payos.lookup(code)).thenReturn(new PaymentProvider.Remote(code,70000,"qr","EXPIRED",0L));
    assertNull(finals.reconcile(adminUser,id,code).pending());
    assertNull(finals.reconcile(adminUser,id,code).pending());
    finals.cash(adminUser,id,"cash-key",70000,70000);
    service.webhook("final");
    service.webhook("final");
    invoices.flush();
    var queue = reconciliation().queue(adminUser);
    assertTrue(queue.cases().getFirst().isPayable());
    assertEquals(1,queue.cases().size());
    reconciliation().resolve(adminUser,id,queue.cases().getFirst().caseId(),"refund-extra",refund(70000));
    assertEquals("SETTLED",billing.invoice(owner,id).state());
    assertEquals(100001,finals.status(adminUser,id,false).netPaid());
  }

  @Test
  void newDebtQrAcceptsOnlyMatchingLink() {
    service.checkout(owner,id);
    service.webhook("valid");
    checkoutDebt();
    var order = finals.reserve(adminUser,id,"payment-1");
    when(payos.create(order.code(),70000,id,order.expiresAt())).thenReturn(
        new PaymentProvider.Link(order.code(),70000,"VND","new","PENDING",URL,"qr"));
    assertTrue(finals.issue(id,order));
    assertNull(finals.reserve(adminUser,id,"payment-2"));
    when(payos.lookup(order.code())).thenReturn(new PaymentProvider.Remote(order.code(),70000,"other","EXPIRED",0L));
    assertThrows(ResponseStatusException.class, () -> finals.reconcile(adminUser,id,order.code()));
    assertNotNull(finals.status(adminUser,id,false).pending());
    when(payos.verify("new")).thenReturn(new PaymentProvider.Receipt(order.code(),70000,"VND","new","newref",true));
    service.webhook("new");
    assertEquals("SETTLED",billing.invoice(owner,id).state());
  }

  @Test
  void conflictingLookupsNeverReleaseAnOrderAfterFundsWereObserved() {
    long code = qr();
    checkoutDebt();
    var work = reconciliation();
    var item = work.queue(adminUser).cases().getFirst();
    when(payos.lookup(code)).thenReturn(new PaymentProvider.Remote(code,70000,"qr","PAID",70000L),
        new PaymentProvider.Remote(code,70000,"qr","EXPIRED",0L));
    assertEquals(70000,work.inspect(adminUser,id,item.caseId()).received());
    assertThrows(ResponseStatusException.class, () -> finals.reconcile(adminUser,id,code));
    assertThrows(ResponseStatusException.class, () -> finals.reconcile(desk,id,code));
    assertNull(finals.status(adminUser,id,false).pending().url());
    assertThrows(ResponseStatusException.class, () -> finals.cash(adminUser,id,"cash-test",70000,70000));
  }

  @Test
  void webhookBetweenFreezeAndCheckoutIsNotLostOnEventReplay() {
    qr();
    finals.freezeDebt(id,new FinalPaymentService.Debt(5,8,100001,70000,22,"outage","debt-key"));
    service.webhook("final");
    assertTrue(finals.frozenDebt(id,100001));
    var event = Event.of(id,5L,4,100001,false).withCheckout(Instant.now().getEpochSecond());
    billing.handle("booking.checked-out",event);
    billing.handle("booking.checked-out",event);
    service.webhook("final");
    assertEquals("SETTLED",billing.invoice(owner,id).state());
    assertEquals(100001,billing.invoice(owner,id).netPaid());
  }

  @Test
  void timeoutThenSignedReceiptRequiresMatchingProviderEvidence() {
    service.checkout(owner,id);
    service.webhook("valid");
    var code = finals.reserve(desk,id,"lost-link").code();
    checkoutDebt();
    String link = "b".repeat(32);
    when(payos.verify("signed")).thenReturn(new PaymentProvider.Receipt(code,70000,"VND",link,"signed-ref",true));
    service.webhook("signed");
    invoices.flush();
    var work = reconciliation();
    var item = work.queue(adminUser).cases().getFirst();
    assertFalse(item.isEligible());
    var action = new ReconciliationService.Decision("APPLY", java.math.BigDecimal.valueOf(70000),
        "PAYOS", null, "Matched transfer");
    when(payos.lookup(code)).thenReturn(new PaymentProvider.Remote(code,70000,link,"PAID",70000L),
        new PaymentProvider.Remote(code,70000,link,"PAID",70000L,
            java.util.List.of(new PaymentProvider.Transfer("signed-ref",70000L))));
    assertThrows(ResponseStatusException.class, () -> work.resolve(adminUser,id,item.caseId(),"apply-ref",action));
    assertEquals(70000,billing.invoice(owner,id).balanceDue());
    work.resolve(adminUser,id,item.caseId(),"apply-ref",action);
    service.webhook("signed");
    assertEquals("SETTLED",billing.invoice(owner,id).state());
    assertEquals(100001,billing.invoice(owner,id).netPaid());
  }

  @Test
  void overpaymentRemainsUnallocatedUntilVerifiedAndRefunded() {
    long code = qr();
    checkoutDebt();
    var excess = new PaymentProvider.Receipt(code,71000,"VND","qr","extra",true);
    finals.receive(excess);
    invoices.flush();
    var work = reconciliation();
    var item = work.queue(adminUser).cases().getFirst();
    assertEquals(71000,item.amount());
    assertEquals(70000,item.expected());
    assertTrue(work.queue(adminUser).debts().getFirst().blocked());
    var transfers = java.util.List.of(new PaymentProvider.Transfer("extra",71000L));
    when(payos.lookup(code)).thenReturn(new PaymentProvider.Remote(code,70000,"qr","PENDING",71000L,transfers),
        new PaymentProvider.Remote(code,70000,"qr","PAID",71000L,transfers));
    assertThrows(ResponseStatusException.class, () -> work.resolve(adminUser,id,item.caseId(),"return-1",refund(71000)));
    work.resolve(adminUser,id,item.caseId(),"return-1",refund(71000));
    finals.receive(excess);
    assertEquals(70000,finals.status(adminUser,id,false).due());
    assertFalse(finals.status(adminUser,id,false).review());
  }

  private long qr() {
    service.checkout(owner,id);
    service.webhook("valid");
    var order = finals.reserve(desk,id,"payos-key");
    long code = order.code();
    when(payos.create(code,70000,id,order.expiresAt())).thenReturn(
        new PaymentProvider.Link(code,70000,"VND","qr","PENDING",URL,"test-qr"));
    finals.issue(id,order);
    assertEquals("test-qr",finals.status(desk,id,false).pending().qr());
    assertEquals(URL,finals.status(desk,id,false).pending().url());
    assertNull(finals.reserve(desk,id,"payos-key"));
    assertThrows(ResponseStatusException.class, () -> finals.cash(desk,id,"cash-key",70000,70000));
    assertThrows(ResponseStatusException.class, () -> billing.charge(desk,id,new ChargeRequest("Tea",10)));
    when(payos.verify("final")).thenReturn(new PaymentProvider.Receipt(code,70000,"VND","qr","ref",true));
    return code;
  }

  @Test
  void signedFinalOnlyOnce() {
    qr();
    service.webhook("final");
    service.webhook("final");
    assertEquals(100001L,finals.status(desk,id,false).netPaid());
    assertTrue(finals.freeze(id,100001));
  }

  @Test
  void cancelledThenCashThenLateWebhook() {
    long code = qr();
    when(payos.lookup(code)).thenReturn(new PaymentProvider.Remote(code,70000,"qr","CANCELLED",0L));
    assertNull(finals.status(desk,id,true).pending());
    finals.cash(desk,id,"cash-key",70000,70000);
    service.webhook("final");
    service.webhook("final");
    assertTrue(finals.status(desk,id,false).review());
    assertEquals(100001L,finals.status(desk,id,false).netPaid());
    assertThrows(ResponseStatusException.class, () -> finals.freeze(id,100001));
  }

  @Test
  void unexpectedAmount() {
    long code = qr();
    finals.receive(new PaymentProvider.Receipt(code,70001,"VND","qr","excess",true));
    assertEquals(70000L,finals.status(desk,id,false).due());
    assertTrue(finals.status(desk,id,false).review());
  }

  @Test
  void lookupDoesNotReplaceWebhookAndExpiredTransferNeedsReview() {
    long code = qr();
    when(payos.lookup(code)).thenReturn(new PaymentProvider.Remote(code,70000,"qr","PAID",70000L));
    var pending = finals.status(desk,id,true);
    assertNull(pending.pending().qr());
    assertEquals(70000L,pending.due());
    db.update("update final_payments set expires_at=1 where order_code=?",code);
    service.webhook("final");
    assertTrue(finals.status(desk,id,false).review());
    assertThrows(ResponseStatusException.class, () -> finals.freeze(id,100001));
  }

  @Test
  void expiryWithoutTransferAllowsFreshCode() {
    long code = qr();
    when(payos.lookup(code)).thenReturn(new PaymentProvider.Remote(code,70000,"qr","EXPIRED",0L));
    assertNull(finals.status(desk,id,true).pending());
    assertNotEquals(code,finals.reserve(desk,id,"new-order").code());
    assertThrows(ResponseStatusException.class, () -> finals.status(owner,id,false));
    assertThrows(ResponseStatusException.class, () -> finals.reserve(owner,id,"new-order"));
  }
}
