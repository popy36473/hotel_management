package vn.hotel.billing.payment;

import static org.springframework.http.HttpStatus.*;
import static vn.hotel.shared.Guard.*;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import vn.hotel.billing.entity.Deposit;
import vn.hotel.billing.entity.Invoice;
import vn.hotel.billing.repository.DepositRepository;
import vn.hotel.billing.repository.InvoiceRepository;

@Service
@RequiredArgsConstructor
public class ReconciliationService {
  private final JdbcTemplate db;
  private final InvoiceRepository invoices;
  private final DepositRepository deposits;
  private final PaymentProvider provider;
  private final FinalPaymentService payments;

  public record Case(String bookingId, String caseId, String category, long orderCode, String reference,
      long amount, long expected, OffsetDateTime observed, String currency,
      @JsonIgnore String link, @JsonIgnore String observedLink, long customer, String transactionId,
      OffsetDateTime createdAt, Long expiresAt, String providerStatus, Long received, String issue,
      long remaining) {
    public boolean isEligible() {
      return reference != null && !reference.isBlank() && amount > 0 && "VND".equals(currency)
          && link != null && !link.isBlank() && link.equals(observedLink);
    }

    public boolean isPayable() {
      return isEligible() && !category.endsWith("_LINK") &&
          (!"FINAL".equals(category) || remaining == 0);
    }

    // A create timeout may precede the signed webhook. A legacy sequence
    // number alone cannot identify a payment across merchant environments.
    boolean unboundReceipt() {
      return "FINAL".equals(category) && link == null && orderCode >= 2_000_000_000_000_000L
          && observedLink != null && observedLink.matches("[0-9a-fA-F]{32}")
          && reference != null && !reference.isBlank() && amount > 0 && "VND".equals(currency);
    }
  }

  public record Decision(@NotBlank @Pattern(regexp = "REFUND|APPLY") String decision,
      @NotNull @Positive @Digits(integer = 16, fraction = 0) BigDecimal expectedAmount,
      @NotBlank @Pattern(regexp = "CASH|BANK_TRANSFER|PAYOS") String method,
      @Size(max = 80) String proof, @NotBlank @Size(max = 240) String note,
      @Size(max = 36) String refundRevision) {
    public Decision(String decision, BigDecimal expectedAmount, String method, String proof, String note) {
      this(decision,expectedAmount,method,proof,note,null);
    }
  }

  public record Record(String bookingId, String caseId, String category, String decision,
      long amount, String method, String proof, String note, long orderCode, String reference,
      long staffId, OffsetDateTime recordedAt, long customer) {}
  public record Debt(String bookingId, long customer, Long room, long total, long paid, long due,
      String reason, Long staffId, OffsetDateTime recordedAt, boolean blocked) {}
  public record Activity(String bookingId, long customer, String action, long amount, Long staffId,
      OffsetDateTime recordedAt, String note, String result, Long orderCode, String reference) {}
  public record Submission(String bookingId, Long handler) {}
  public record Queue(List<Case> cases, List<Record> history, List<Debt> debts, List<Activity> activities,
      List<Submission> submissions) {}
  public record Inspection(String status, Long received, boolean referenceMatched) {}

  private List<Case> cases(String filter, Object... args) {
    return db.query("""
        select c.*,i.customer,p.id as transaction_id,coalesce(p.created_at,d.created_at) as created_at,
          coalesce(p.expires_at,d.expires_at) as expires_at,
          p.provider_status,p.provider_received,
          case when c.category='DEPOSIT_LINK' and d.webhook_pending then 'AWAIT_WEBHOOK'
               when c.category='FINAL_LINK' then p.issue_reason end as issue_reason,
          i.room_total+i.extras-i.final_paid+i.refunded-d.amount as remaining
        from reconciliation_cases c join invoices i on c.booking_id=i.booking_id
        join booking_deposits d on d.booking_id=i.booking_id
        left join final_payments p on p.order_code=c.order_code and p.booking_id=c.booking_id
        """ + filter, (rs, n) ->
        new Case(rs.getString("booking_id"), rs.getString("case_id"), rs.getString("category"),
            rs.getLong("order_code"), rs.getString("payment_reference"), rs.getLong("amount"),
            rs.getLong("expected"), rs.getObject("observed", OffsetDateTime.class),
            rs.getString("currency"), rs.getString("link_id"), rs.getString("observed_link"),
            rs.getLong("customer"), rs.getString("transaction_id"), rs.getObject("created_at", OffsetDateTime.class),
            rs.getObject("expires_at",Long.class), rs.getString("provider_status"),
            rs.getObject("provider_received",Long.class), rs.getString("issue_reason"),rs.getLong("remaining")), args);
  }

  private List<Record> records(String filter, Object... args) {
    return db.query("select r.*,(select customer from invoices i where i.booking_id=r.booking_id) as customer from invoice_resolutions r " + filter, (rs, n) ->
        new Record(rs.getString("booking_id"), rs.getString("case_id"), rs.getString("category"),
            rs.getString("decision"), rs.getLong("amount"), rs.getString("method"),
            rs.getString("proof"), rs.getString("note"), rs.getLong("order_code"),
            rs.getString("source_reference"), rs.getLong("staff_id"),
            rs.getObject("recorded_at", OffsetDateTime.class), rs.getLong("customer")), args);
  }

  private List<Debt> debts() {
    return db.query("""
        select i.booking_id,i.customer,i.debt_room,i.room_total+i.extras,
          d.amount+i.final_paid-i.refunded,i.debt_reason,i.debt_staff,i.debt_at,
          (i.reviewing or d.webhook_pending or i.pending_code is not null)
        from invoices i join booking_deposits d on i.booking_id=d.booking_id
        where i.state='BALANCE_DUE' and i.checked_out_on is not null and d.status='PAID'
        order by i.debt_at desc,i.booking_id
        """, (rs,n) -> new Debt(rs.getString(1),rs.getLong(2),rs.getObject(3,Long.class),
            rs.getLong(4),rs.getLong(5),rs.getLong(4)-rs.getLong(5),rs.getString(6),
            rs.getObject(7,Long.class),rs.getObject(8,OffsetDateTime.class),rs.getBoolean(9)));
  }

  private List<Activity> activities() {
    // Derive history from the original instruction and receipts, never copy receipts.
    return db.query("""
        select booking_id,customer,'DEBT',debt_amount,debt_staff,debt_at,debt_reason,
          case when checked_out_on is null then 'PROCESSING' else 'CHECKED_OUT' end,
          cast(null as bigint),cast(null as varchar(128)) from invoices where debt_at is not null
        union all
        select i.booking_id,i.customer,'COLLECT',p.amount,p.staff_id,p.paid_at,p.method,
          p.status,p.order_code,p.payment_reference
        from invoices i join final_payments p on i.booking_id=p.booking_id
        where p.status='PAID' and p.debt_collection=true
        union all
        select i.booking_id,i.customer,'RELEASE',p.amount,p.released_by,p.released_at,p.release_reason,
          'RELEASED',p.order_code,p.payment_reference
        from invoices i join final_payments p on i.booking_id=p.booking_id where p.released_at is not null
        order by 6 desc
        """, (rs,n) -> new Activity(rs.getString(1),rs.getLong(2),rs.getString(3),rs.getLong(4),
            rs.getObject(5,Long.class),rs.getObject(6,OffsetDateTime.class),rs.getString(7),
            rs.getString(8),rs.getObject(9,Long.class),rs.getString(10)));
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Queue queue(Jwt user) {
    requireAdmin(user);
    return new Queue(cases("order by c.observed desc nulls last, c.booking_id, c.case_id"),
        records("order by recorded_at desc, id"), debts(), activities(),
        db.query("select booking_id,handler from refund_accounts",
            (rs,n) -> new Submission(rs.getString(1),rs.getObject(2,Long.class))));
  }

  private Case open(String id, String caseId) {
    var result = cases("where c.booking_id=? and c.case_id=?", id, caseId);
    check(result.size() == 1);
    return result.getFirst();
  }

  @Transactional
  public Inspection inspect(Jwt user, String id, String caseId) {
    requireAdmin(user);
    invoices.findLockedByBookingId(id).orElseThrow();
    var item = open(id, caseId);
    PaymentProvider.Remote remote;
    try {
      remote = provider.lookup(item.orderCode());
    } catch (RuntimeException unavailable) {
      throw new ResponseStatusException(SERVICE_UNAVAILABLE);
    }
    check(remote != null && remote.code() == item.orderCode() && remote.amount() == item.expected()
        && remote.id() != null && remote.id().equals(item.unboundReceipt() ? item.observedLink() : item.link()));
    // Never credit a lookup. Remember evidence even if a later lookup contradicts it.
    if ("FINAL_LINK".equals(item.category()) && remote.hasFunds()) {
      db.update("""
          update final_payments set funds_observed=true,provider_status=?,provider_received=?,
            issue_reason='AWAIT_WEBHOOK',qr=null,checkout_url=null where order_code=? and status='PENDING'
          """, remote.status(), remote.received(), item.orderCode());
    }
    boolean matched = (item.isEligible() || item.unboundReceipt()) && remote.transfers().stream().anyMatch(t ->
        item.reference().equals(t.reference()) && Long.valueOf(item.category().equals("DEPOSIT")
            || item.category().equals("EXCESS") ? item.expected() : item.amount()).equals(t.amount()));
    return new Inspection(remote.status(), remote.received(), matched);
  }

  // Manual refunds attest to an external payment already made. This code never initiates a payout.
  @Transactional
  public Record resolve(Jwt user, String id, String caseId, String key, Decision action) {
    requireAdmin(user);
    check(key.matches("[A-Za-z0-9_-]{8,80}"));
    var bill = invoices.findLockedByBookingId(id).orElseThrow();
    long staff = userId(user);
    String proof = action.proof() == null ? null : action.proof().strip().toUpperCase(Locale.ROOT);
    var previous = records("where booking_id=? and request_key=?", id, key);
    if (!previous.isEmpty()) {
      var saved = previous.getFirst();
      check(saved.staffId() == staff && saved.caseId().equals(caseId)
          && saved.amount() == action.expectedAmount().longValueExact()
          && saved.decision().equals(action.decision()) && saved.method().equals(action.method())
          && Objects.equals(saved.proof(), proof) && saved.note().equals(action.note().strip()));
      return saved;
    }
    var item = open(id, caseId);
    Inspection verified = null;
    if (item.unboundReceipt()) {
      verified = inspect(user,id,caseId);
      check(verified.referenceMatched());
      check(db.update("""
          update final_payments set link_id=? where booking_id=? and order_code=? and link_id is null and status='REVIEW'
          """,item.observedLink(),id,item.orderCode()) == 1);
    }
    check((item.isEligible() || verified != null) && item.amount() == action.expectedAmount().longValueExact()
        && !action.note().isBlank() && action.note().length() <= 240);
    boolean transfer = "FINAL".equals(item.category()) || "EXTRA_DEPOSIT".equals(item.category());
    var deposit = deposits.findByBookingId(id).orElseThrow();
    boolean allocated = !transfer && deposit.getCreditedAt() != null;
    if (transfer) {
      check(db.queryForObject("""
          select (select count(*) from final_payments where payment_reference=?) +
                 (select count(*) from booking_deposits where payment_reference=?) +
                 (select count(*) from invoice_resolutions where source_reference=?)
          """, Long.class, item.reference(), item.reference(), item.reference()) == 0);
    }
    if ("APPLY".equals(action.decision())) {
      check("PAYOS".equals(action.method()) && proof == null && "FINAL".equals(item.category())
          && item.amount() == item.expected() && deposit.getStatus() == Deposit.Status.PAID);
      var result = verified == null ? inspect(user, id, caseId) : verified;
      check(result.referenceMatched() && "PAID".equals(result.status())
          && Long.valueOf(item.amount()).equals(result.received()));
      payments.acceptReviewed(bill, item.orderCode(), item.reference(), item.amount(), item.observed());
    } else {
      check("REFUND".equals(action.decision()) && List.of("CASH","BANK_TRANSFER").contains(action.method())
          && proof != null && proof.matches("[A-Z0-9][A-Z0-9_./-]{3,79}")
          && !proof.equalsIgnoreCase(item.reference()));
      // Refunding a partial or mismatched transfer must not allow collection
      // while the original payment link can still accept another transfer.
      if ("FINAL".equals(item.category()) && item.remaining() > 0) {
        var result = verified == null ? inspect(user, id, caseId) : verified;
        check(result.referenceMatched() && List.of("PAID","CANCELLED","EXPIRED","FAILED").contains(result.status())
            && result.received() != null && result.received() >= item.amount());
      }
      if (!transfer) {
        check(bill.getPendingCode() == null && item.orderCode() == deposit.getOrderCode());
        if ("DEPOSIT".equals(item.category())) {
          check(deposit.getStatus() == Deposit.Status.REVIEW && "REFUND_PENDING".equals(bill.getState())
              && bill.getFinalPaid() == 0 && bill.net(deposit.getAmount()) == item.amount());
          // The invoice lock also serializes submission, claim and release.
          if (action.refundRevision() == null) {
            check(db.queryForObject("select count(*) from refund_accounts where booking_id=?",Integer.class,id)==0);
          } else {
            check(db.update("delete from refund_accounts where booking_id=? and handler=? and revision=?",
                id,staff,action.refundRevision())==1);
          }
          deposit.setStatus(Deposit.Status.REFUNDED);
          bill.setState("REFUNDED");
        } else {
          check("EXCESS".equals(item.category()) && deposit.getStatus() == Deposit.Status.PAID
              && bill.remaining(deposit.getAmount()) == -item.amount());
          if ("REFUND_PENDING".equals(bill.getState())) {
            check(bill.getCheckedOutOn() != null);
            bill.setState("SETTLED");
          }
        }
        bill.setRefunded(Math.addExact(bill.getRefunded(), item.amount()));
      }
    }

    if (transfer) {
      String table = "FINAL".equals(item.category()) ? "payment_reviews" : "deposit_reviews";
      check(db.update("update " + table + " set resolution=? "
          + "where order_code=? and payment_reference=? and resolution is null", action.decision(), item.orderCode(), item.reference()) == 1);
      if ("REFUND".equals(action.decision())) {
        db.update("update final_payments set status='REFUNDED' where order_code=? and status='REVIEW'",
            item.orderCode());
      }
      bill.setReviewing(db.queryForObject("""
          select count(*) from reconciliation_cases where booking_id=? and category in ('FINAL','EXTRA_DEPOSIT')
          """, Integer.class, id) > 0);
    }
    try {
      db.update("""
          insert into invoice_resolutions(id,booking_id,request_key,case_id,category,decision,
             amount,allocated,method,proof,note,order_code,source_reference,staff_id)
          values(?,?,?,?,?,?,?,?,?,?,?,?,?,?)
          """, UUID.randomUUID().toString(), id, key, caseId, item.category(), action.decision(),
          item.amount(), allocated, action.method(), proof, action.note().strip(), item.orderCode(),
          item.reference(), staff);
    } catch (DuplicateKeyException conflict) {
      throw new ResponseStatusException(CONFLICT);
    }
    return records("where booking_id=? and request_key=?", id, key).getFirst();
  }
}
