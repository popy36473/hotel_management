package vn.hotel.billing.payment;

import static vn.hotel.shared.Guard.*;
import static org.springframework.http.HttpStatus.*;

import java.net.URI;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import vn.hotel.billing.entity.*;
import vn.hotel.billing.repository.*;

@Service
@lombok.extern.slf4j.Slf4j
@Transactional
@RequiredArgsConstructor
public class FinalPaymentService {
  private final InvoiceRepository invoices;
  private final DepositRepository deposits;
  private final JdbcTemplate db;
  private final PaymentProvider provider;
  private final BookingClient bookings;
  @Value("${hotel.internal-key:}") private String internal;

  public record Entry(String id, String purpose, String method, String status, long amount,
      Long staffId, OffsetDateTime paidAt, Long orderCode, Long change) {}
  public record Balance(long total, long deposit, long extras, long netPaid, long refunded,
      Long due, boolean review, boolean frozen, List<Entry> history, Pending pending) {}
  public record Pending(long code, long expiresAt, String url, String qr) {}
  public record Reservation(long code, long amount, long expiresAt) {}
  public record Debt(long customer, long room, long total, long expected, long staff, String reason, String key) {}

  private Invoice lock(String id) {
    return invoices.findLockedByBookingId(id).orElseThrow();
  }

  private Deposit deposit(String id) {
    return deposits.findByBookingId(id).orElseThrow();
  }

  private long validDue(Invoice bill) {
    var d = deposit(bill.getBookingId());
    check("DEPOSIT_PAID".equals(bill.getState()) && !bill.isReviewing()
        && d.getStatus() == Deposit.Status.PAID && bill.getCheckedOutOn() == null
        && bill.getRoomTotal() > 0 && bill.getExtras() >= 0 && bill.net(d.getAmount()) >= 0);
    return bill.remaining(d.getAmount());
  }

  @Transactional(readOnly = true)
  public List<String> pendingCheckouts(String after) {
    return invoices.pendingCheckouts(after);
  }

  public boolean freeze(String id, long total) {
    var bill = lock(id);
    check(total == bill.getRoomTotal() && bill.getPendingCode() == null && validDue(bill) == 0);
    bill.setFrozen(true);
    return true;
  }

  public boolean freezeDebt(String id, Debt request) {
    var bill = lock(id);
    check(request.staff() > 0 && request.room() > 0 && request.expected() > 0
        && request.key() != null && request.key().matches("[A-Za-z0-9_-]{8,80}")
        && request.reason() != null && !request.reason().isBlank() && request.reason().length() <= 240
        && request.customer() == bill.getCustomer() && request.total() == bill.getRoomTotal());
    if (bill.getDebtAt() != null) {
      check(request.key().equals(bill.getDebtKey()) && request.staff() == bill.getDebtStaff()
          && request.room() == bill.getDebtRoom() && request.expected() == bill.getDebtAmount()
          && request.reason().equals(bill.getDebtReason()));
      return true;
    }
    var d = deposit(id);
    check(!bill.isFrozen() && bill.getCheckedOutOn() == null && "DEPOSIT_PAID".equals(bill.getState())
        && d.getStatus() == Deposit.Status.PAID && bill.remaining(d.getAmount()) == request.expected());
    // Preserve pending_code and reviewing. Neither is permission to collect again.
    bill.setDebtKey(request.key());
    bill.setDebtAt(OffsetDateTime.now());
    bill.setDebtRoom(request.room());
    bill.setDebtStaff(request.staff());
    bill.setDebtReason(request.reason());
    bill.setDebtAmount(request.expected());
    bill.setFrozen(true);
    return true;
  }

  public boolean frozenDebt(String id, long total) {
    var bill = lock(id);
    return bill.isFrozen() && bill.getDebtAt() != null && bill.getCheckedOutOn() == null
        && "DEPOSIT_PAID".equals(bill.getState()) && total == bill.getRoomTotal();
  }

  private void authorizeCollection(Jwt user, Invoice bill) {
    if (bill.getDebtAt() != null || bill.getCheckedOutOn() != null) requireAdmin(user);
  }

  private long collectable(Invoice bill) {
    if (bill.outstanding()) {
      var d = deposit(bill.getBookingId());
      long remaining = bill.remaining(d.getAmount());
      check(d.getStatus() == Deposit.Status.PAID && remaining > 0 && !d.isWebhookPending()
          && !bill.isReviewing() && bill.getPendingCode() == null);
      return remaining;
    }
    long due = validDue(bill);
    check(!bill.isFrozen() && bill.getPendingCode() == null && due > 0);
    Long total = bookings.checkedInTotal(bill.getBookingId(), internal);
    check(total != null && total == bill.getRoomTotal());
    return due;
  }

  private void credit(Invoice bill, long amount) {
    bill.setFinalPaid(Math.addExact(bill.getFinalPaid(), amount));
    if (bill.outstanding()) bill.setState("SETTLED");
  }

  private boolean replay(String id, String key, String method, Long tendered, Long staff) {
    check(key.matches("[A-Za-z0-9_-]{8,80}"));
    var rows = db.query("""
        select method,tendered,staff_id from final_payments where booking_id=? and request_key=?
        """, (rs,n) -> method.equals(rs.getString(1))
            && java.util.Objects.equals(tendered, rs.getObject(2, Long.class))
            && staff.equals(rs.getLong(3)), id, key);
    if (rows.isEmpty()) return false;
    check(rows.getFirst());
    return true;
  }

  public Balance cash(Jwt user, String id, String key, long tendered, long expected) {
    require(staff(user));
    var bill = lock(id);
    authorizeCollection(user, bill);
    check(tendered > 0 && tendered <= 9_007_199_254_740_991L);
    if (replay(id, key, "CASH", tendered, userId(user))) {
      check(expected == db.queryForObject("select amount from final_payments where booking_id=? and request_key=?",
          Long.class, id, key));
    } else {
      long due = collectable(bill);
      check(expected == due && tendered >= due);
      db.update("""
          insert into final_payments(id,booking_id,request_key,staff_id,method,amount,tendered,status,paid_at,debt_collection)
          values(?,?,?,?,'CASH',?,?,'PAID',current_timestamp,?)
          """, UUID.randomUUID().toString(), id, key, userId(user), due, tendered, bill.outstanding());
      credit(bill, due);
    }
    return snapshot(bill);
  }

  // Persist the order before issuing a link. Never retry creation after an ambiguous timeout.
  public Reservation reserve(Jwt user, String id, String key) {
    require(staff(user));
    var bill = lock(id);
    authorizeCollection(user, bill);
    check(!bill.isFrozen() || bill.outstanding());
    if (replay(id, key, "PAYOS", null, userId(user)) || bill.getPendingCode() != null) return null;
    if (!provider.configured()) throw new ResponseStatusException(SERVICE_UNAVAILABLE);
    long due = collectable(bill);
    // Independent databases may share a merchant account. Keep the final webhook
    // namespace, JS safe integers and the unique constraint in final_payments.
    long code = java.util.concurrent.ThreadLocalRandom.current()
        .nextLong(2_000_000_000_000_000L, 9_007_199_254_740_992L);
    long expires = Instant.now().getEpochSecond() + 900;
    db.update("""
        insert into final_payments(id,booking_id,request_key,staff_id,method,amount,status,order_code,expires_at)
        values(?,?,?,?,'PAYOS',?,'PENDING',?,?)
        """, UUID.randomUUID().toString(), id, key, userId(user), due, code, expires);
    bill.setPendingCode(code);
    return new Reservation(code, due, expires);
  }

  private void logFailure(String operation, long code, RuntimeException error) {
    var api = error instanceof vn.payos.exception.APIException e ? e : null;
    log.warn("payOS final {} order={} error={} http={} providerCode={}", operation, code,
        error.getClass().getSimpleName(), api == null ? null : api.getStatusCode().orElse(null),
        api == null ? null : api.getErrorCode().filter(s -> s.matches("[0-9]{1,6}")).orElse(null));
  }

  private void fail(Invoice bill, long code) {
    check(db.update("""
        update final_payments set status='FAILED'
        where booking_id=? and order_code=? and status='PENDING' and link_id is null
        and payment_reference is null
        """, bill.getBookingId(), code) == 1);
    bill.setPendingCode(null);
  }

  // Commit diagnostic fields only on a controlled provider failure. Database
  // exceptions still roll back. Never store the raw SDK message.
  static class ProviderFailure extends ResponseStatusException {
    ProviderFailure(org.springframework.http.HttpStatus status) { super(status); }
  }

  private ProviderFailure failure(long code, String reason, org.springframework.http.HttpStatus status) {
    db.update("update final_payments set issue_reason=? where order_code=?", reason, code);
    return new ProviderFailure(status);
  }

  @Transactional(noRollbackFor = ProviderFailure.class)
  public boolean issue(String id, Reservation order) {
    var bill = lock(id);
    check(Long.valueOf(order.code()).equals(bill.getPendingCode()));
    PaymentProvider.Link link;
    try {
      link = provider.create(order.code(), order.amount(), id, order.expiresAt());
    } catch (RuntimeException error) {
      logFailure("create", order.code(), error);
      if (error instanceof vn.payos.exception.APIException api
          && List.of(400,401,403,422).contains(api.getStatusCode().orElse(0))) {
        fail(bill, order.code());
        db.update("update final_payments set issue_reason='REJECTED' where order_code=?", order.code());
        return false;
      }
      throw failure(order.code(), "CREATE_UNKNOWN", SERVICE_UNAVAILABLE);
    }
    try {
      URI url = URI.create(link.url());
      check("https".equals(url.getScheme()) && "pay.payos.vn".equalsIgnoreCase(url.getHost())
          && url.getUserInfo() == null && url.getPort() == -1 && !link.id().isBlank()
          && order.code() == link.code() && order.amount() == link.amount()
          && "VND".equals(link.currency()) && "PENDING".equals(link.status()));
    } catch (RuntimeException error) {
      logFailure("validate-link", order.code(), error);
      throw failure(order.code(), "INVALID_LINK", SERVICE_UNAVAILABLE);
    }
    db.update("update final_payments set link_id=?,checkout_url=?,qr=? where order_code=?",
        link.id(), link.url(), link.qr(), order.code());
    return true;
  }

  public void receive(PaymentProvider.Receipt r) {
    if (!r.successful() || r.amount() <= 0 || r.reference() == null || r.reference().isBlank()
        || r.reference().length() > 128) throw new ResponseStatusException(BAD_REQUEST);
    var ids = db.queryForList("select booking_id from final_payments where order_code=?", String.class, r.code());
    if (ids.isEmpty()) return;
    var bill = lock(ids.getFirst());
    var row = db.queryForMap("select * from final_payments where order_code=?", r.code());
    boolean matches = "PAYOS".equals(row.get("method")) && r.linkId() != null && r.linkId().equals(row.get("link_id"))
        && "VND".equals(r.currency()) && Long.valueOf(r.amount()).equals(row.get("amount"));
    if (r.reference().equals(row.get("payment_reference"))) {
      check(matches);
      return;
    }
    if (db.queryForObject("select count(*) from payment_reviews where order_code=? and payment_reference=?",
        Integer.class, r.code(), r.reference()) > 0) return;
    var d = deposit(bill.getBookingId());
    // A signed receipt may arrive between the freeze and the Kafka event, or
    // after checkout. Local QR expiry alone cannot invalidate a debt receipt.
    boolean debt = bill.outstanding() || (bill.getDebtAt() != null && bill.isFrozen()
        && "DEPOSIT_PAID".equals(bill.getState()) && bill.getCheckedOutOn() == null);
    boolean active = !bill.isFrozen() && "DEPOSIT_PAID".equals(bill.getState())
        && (Long) row.get("expires_at") > Instant.now().getEpochSecond();
    if (matches && "PENDING".equals(row.get("status"))
        && Long.valueOf(r.code()).equals(bill.getPendingCode())
        && (active || debt) && d.getStatus() == Deposit.Status.PAID
        && !bill.isReviewing() && r.amount() == bill.remaining(d.getAmount())
        && db.queryForObject("""
            select (select count(*) from final_payments where payment_reference=?) +
                   (select count(*) from booking_deposits where payment_reference=?) +
                   (select count(*) from invoice_resolutions where source_reference=?)
            """, Long.class, r.reference(), r.reference(), r.reference()) == 0) {
      db.update("""
          update final_payments set status='PAID',paid_at=current_timestamp,payment_reference=?,debt_collection=?
          where order_code=?
          """, r.reference(), debt, r.code());
      credit(bill, r.amount());
    } else {
      db.update("insert into payment_reviews(order_code,payment_reference,received,currency,link_id) values(?,?,?,?,?)",
          r.code(), r.reference(), r.amount(), r.currency(), r.linkId());
      db.update("update final_payments set status='REVIEW' where order_code=? and status<>'PAID'", r.code());
      bill.setReviewing(true);
    }
    if (Long.valueOf(r.code()).equals(bill.getPendingCode())) bill.setPendingCode(null);
  }

  // Called within the locked admin resolution, after signed webhook and provider cross-check.
  void acceptReviewed(Invoice bill, long code, String reference, long amount, OffsetDateTime observed) {
    String id = bill.getBookingId();
    check(bill.isReviewing() && bill.getPendingCode() == null
        && bill.remaining(deposit(id).getAmount()) == amount);
    if (!bill.outstanding()) {
      check(!bill.isFrozen() && "DEPOSIT_PAID".equals(bill.getState()) && bill.getCheckedOutOn() == null);
      Long total = bookings.checkedInTotal(id, internal);
      check(total != null && total == bill.getRoomTotal());
    }
    check(db.update("""
        update final_payments set status='PAID', payment_reference=?, paid_at=?
        where booking_id=? and order_code=? and status='REVIEW' and payment_reference is null and amount=?
        """, reference, observed, id, code, amount) == 1);
    credit(bill, amount);
  }

  @Transactional(noRollbackFor = ProviderFailure.class)
  public Balance reconcile(Jwt user, String id, long code) {
    requireAdmin(user);
    var bill = lock(id);
    if (!Long.valueOf(code).equals(bill.getPendingCode())) {
      check(db.queryForObject("""
          select count(*) from final_payments where booking_id=? and order_code=? and released_at is not null
          """, Integer.class, id, code) == 1);
      return snapshot(bill);
    }
    return refresh(user, bill);
  }

  @Transactional(noRollbackFor = ProviderFailure.class)
  public Balance status(Jwt user, String id, boolean refresh) {
    require(staff(user));
    var bill = lock(id);
    if (bill.outstanding() || (bill.getDebtAt() != null && bill.getCheckedOutOn() == null)) requireAdmin(user);
    return refresh ? refresh(user, bill) : snapshot(bill);
  }

  private void released(long code, Jwt user, String reason) {
    db.update("""
        update final_payments set released_at=current_timestamp,released_by=?,release_reason=?
        where order_code=? and released_at is null
        """, userId(user), reason, code);
  }

  private Balance refresh(Jwt user, Invoice bill) {
    String id = bill.getBookingId();
    if (bill.getPendingCode() != null) {
      long code = bill.getPendingCode();
      var row = db.queryForMap("select * from final_payments where order_code=?", code);
      check(id.equals(row.get("booking_id")) && "PENDING".equals(row.get("status")));
      boolean observed = Boolean.TRUE.equals(row.get("funds_observed"));
      PaymentProvider.Remote remote;
      try {
        remote = provider.lookup(code);
      } catch (RuntimeException unavailable) {
        logFailure("lookup", code, unavailable);
        if (unavailable instanceof vn.payos.exception.NotFoundException missing
            && missing.getErrorCode().filter(s -> s.matches("[0-9]{1,6}")).isPresent()
            && row.get("link_id") == null && !observed && !bill.isReviewing()
            && (row.get("issue_reason") == null || List.of("LOOKUP_FAILED","CREATE_UNKNOWN").contains(row.get("issue_reason")))
            && (Long) row.get("expires_at") < Instant.now().getEpochSecond()) {
          fail(bill, code);
          released(code, user, "NOT_FOUND");
          return snapshot(bill);
        }
        if (observed || (row.get("issue_reason") != null && !"CREATE_UNKNOWN".equals(row.get("issue_reason"))))
          throw new ProviderFailure(SERVICE_UNAVAILABLE);
        throw failure(code, "LOOKUP_FAILED", SERVICE_UNAVAILABLE);
      }
      boolean validId = remote.id() != null && !remote.id().isBlank()
          && (row.get("link_id") == null || remote.id().equals(row.get("link_id")));
      if (remote.code() != code || !validId || !Long.valueOf(remote.amount()).equals(row.get("amount"))) {
        log.warn("payOS final lookup mismatch order={} returnedOrder={} linkMatches={} expected={} returned={}",
            code, remote.code(), validId, row.get("amount"), remote.amount());
        throw failure(code, "MISMATCH", CONFLICT);
      }
      if (row.get("link_id") == null && (code < 2_000_000_000_000_000L
          || !remote.id().matches("[a-fA-F0-9]{32}"))) {
        throw failure(code, "UNBOUND", CONFLICT);
      }
      // Only recover an unbound link in the randomized namespace. Legacy
      // sequence values can identify a different environment's payment.
      if (row.get("link_id") == null) {
        String url = "PENDING".equals(remote.status()) && Long.valueOf(0).equals(remote.received())
            && remote.transfers().isEmpty() && (Long) row.get("expires_at") > Instant.now().getEpochSecond()
            ? "https://pay.payos.vn/web/" + remote.id() : null;
        db.update("update final_payments set link_id=?, checkout_url=? where order_code=?", remote.id(), url, code);
      }
      // A provider lookup can stop display of a QR, but cannot post a receipt.
      boolean money = remote.hasFunds();
      if (observed && !money) throw failure(code, "AWAIT_WEBHOOK", CONFLICT);
      db.update("""
          update final_payments set provider_status=?, provider_received=?, issue_reason=?, funds_observed=?
          where order_code=?
          """, remote.status(), remote.received(), money ? "AWAIT_WEBHOOK" : null, money, code);
      if (money) {
        db.update("update final_payments set checkout_url=null, qr=null where order_code=?", code);
      }
      if (List.of("CANCELLED","EXPIRED","FAILED").contains(remote.status())
          && Long.valueOf(0).equals(remote.received()) && remote.transfers().isEmpty()) {
        db.update("update final_payments set status=? where order_code=?", remote.status(), code);
        released(code, user, remote.status());
        bill.setPendingCode(null);
      }
    }
    return snapshot(bill);
  }

  private Balance snapshot(Invoice bill) {
    String id = bill.getBookingId();
    var d = deposits.findByBookingId(id).orElse(null);
    long paid = d != null && d.getStatus() == Deposit.Status.PAID ? d.getAmount() : 0;
    var history = db.query("""
        select id,method,status,amount,staff_id,paid_at,order_code,tendered-amount
        from final_payments where booking_id=? order by created_at desc
        """, (rs,n) -> new Entry(rs.getString(1),"FINAL_PAYMENT",rs.getString(2),rs.getString(3),
            rs.getLong(4),rs.getLong(5),rs.getObject(6,OffsetDateTime.class),rs.getObject(7,Long.class),
            rs.getObject(8,Long.class)), id);
    if (bill.isReviewing()) {
      history.addAll(db.query("""
          select case_id,amount,observed,order_code,category from reconciliation_cases
          where booking_id=? and category in ('EXTRA_DEPOSIT','FINAL') order by observed desc
          """, (rs,n) -> new Entry(rs.getString(1), "FINAL".equals(rs.getString(5)) ? "FINAL_PAYMENT" : "DEPOSIT", "PAYOS",
              "REVIEW", rs.getLong(2), null, rs.getObject(3, OffsetDateTime.class),
              rs.getLong(4), null), id));
    }
    history.addAll(db.query("""
        select id,method,amount,staff_id,recorded_at,order_code from invoice_resolutions
        where booking_id=? and decision='REFUND' order by recorded_at desc
        """, (rs,n) -> new Entry(rs.getString(1),"REFUND",rs.getString(2),"REFUNDED",rs.getLong(3),
            rs.getLong(4),rs.getObject(5,OffsetDateTime.class),rs.getLong(6),null), id));
    if (d != null) history.add(new Entry(d.getOrderCode().toString(),"DEPOSIT","PAYOS",d.getStatus().name(),
        d.getAmount(),null,d.getCreditedAt(),d.getOrderCode(),null));
    Pending pending = bill.getPendingCode() == null ? null : db.queryForObject("""
        select order_code,expires_at,
          case when issue_reason is null then checkout_url end,
          case when issue_reason is null then qr end from final_payments where order_code=?
        """, (rs,n) -> new Pending(rs.getLong(1),rs.getLong(2),rs.getString(3),rs.getString(4)), bill.getPendingCode());
    Long due = switch (bill.getState()) {
      case "VOID", "SETTLED", "REFUND_PENDING", "REFUNDED" -> 0L;
      default -> d == null ? null : Math.max(0,bill.remaining(paid));
    };
    return new Balance(Math.addExact(bill.getRoomTotal(),bill.getExtras()),paid,bill.getExtras(),
        bill.net(d != null && d.getPaymentReference() != null ? d.getAmount() : paid),bill.getRefunded(),due,
        bill.isReviewing() || (d != null && d.isWebhookPending()),bill.isFrozen() && !bill.outstanding(),history,pending);
  }
}
