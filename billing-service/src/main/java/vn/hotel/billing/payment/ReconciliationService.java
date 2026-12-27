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
      @JsonIgnore String link, @JsonIgnore String observedLink) {
    public boolean isEligible() {
      return reference != null && !reference.isBlank() && amount > 0 && "VND".equals(currency)
          && link != null && !link.isBlank() && link.equals(observedLink);
    }
  }

  public record Decision(@NotBlank @Pattern(regexp = "REFUND|APPLY") String decision,
      @NotNull @Positive @Digits(integer = 16, fraction = 0) BigDecimal expectedAmount,
      @NotBlank @Pattern(regexp = "CASH|BANK_TRANSFER|PAYOS") String method,
      @Size(max = 80) String proof, @NotBlank @Size(max = 240) String note) {}

  public record Record(String bookingId, String caseId, String category, String decision,
      long amount, String method, String proof, String note, long orderCode, String reference,
      long staffId, OffsetDateTime recordedAt) {}
  public record Queue(List<Case> cases, List<Record> history) {}
  public record Inspection(String status, Long received, boolean referenceMatched) {}

  private List<Case> cases(String filter, Object... args) {
    return db.query("select * from reconciliation_cases " + filter, (rs, n) ->
        new Case(rs.getString("booking_id"), rs.getString("case_id"), rs.getString("category"),
            rs.getLong("order_code"), rs.getString("payment_reference"), rs.getLong("amount"),
            rs.getLong("expected"), rs.getObject("observed", OffsetDateTime.class),
            rs.getString("currency"), rs.getString("link_id"), rs.getString("observed_link")), args);
  }

  private List<Record> records(String filter, Object... args) {
    return db.query("select * from invoice_resolutions " + filter, (rs, n) ->
        new Record(rs.getString("booking_id"), rs.getString("case_id"), rs.getString("category"),
            rs.getString("decision"), rs.getLong("amount"), rs.getString("method"),
            rs.getString("proof"), rs.getString("note"), rs.getLong("order_code"),
            rs.getString("source_reference"), rs.getLong("staff_id"),
            rs.getObject("recorded_at", OffsetDateTime.class)), args);
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Queue queue(Jwt user) {
    requireAdmin(user);
    return new Queue(cases("order by observed desc nulls last, booking_id, case_id"),
        records("order by recorded_at desc, id"));
  }

  private Case open(String id, String caseId) {
    var result = cases("where booking_id=? and case_id=?", id, caseId);
    check(result.size() == 1);
    return result.getFirst();
  }

  public Inspection inspect(Jwt user, String id, String caseId) {
    requireAdmin(user);
    var item = open(id, caseId);
    PaymentProvider.Remote remote;
    try {
      remote = provider.lookup(item.orderCode());
    } catch (RuntimeException unavailable) {
      throw new ResponseStatusException(SERVICE_UNAVAILABLE);
    }
    check(remote != null && remote.code() == item.orderCode() && remote.amount() == item.expected()
        && remote.id() != null && remote.id().equals(item.link()));
    boolean matched = item.isEligible() && remote.transfers().stream().anyMatch(t ->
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
    check(item.isEligible() && item.amount() == action.expectedAmount().longValueExact()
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
      var result = inspect(user, id, caseId);
      check(result.referenceMatched() && "PAID".equals(result.status())
          && Long.valueOf(item.amount()).equals(result.received()));
      payments.acceptReviewed(bill, item.orderCode(), item.reference(), item.amount(), item.observed());
    } else {
      check("REFUND".equals(action.decision()) && List.of("CASH","BANK_TRANSFER").contains(action.method())
          && proof != null && proof.matches("[A-Z0-9][A-Z0-9_./-]{3,79}")
          && !proof.equalsIgnoreCase(item.reference()));
      if (!transfer) {
        check(bill.getPendingCode() == null && item.orderCode() == deposit.getOrderCode());
        if ("DEPOSIT".equals(item.category())) {
          check(deposit.getStatus() == Deposit.Status.REVIEW && "REFUND_PENDING".equals(bill.getState())
              && bill.getFinalPaid() == 0 && bill.net(deposit.getAmount()) == item.amount());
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
