package vn.hotel.billing.service.impl;

import static vn.hotel.shared.Guard.check;
import static vn.hotel.shared.Guard.require;
import static vn.hotel.shared.Guard.staff;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import lombok.RequiredArgsConstructor;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import vn.hotel.billing.dto.request.ChargeRequest;
import vn.hotel.billing.dto.response.InvoiceResponse;
import vn.hotel.billing.entity.Charge;
import vn.hotel.billing.entity.ChargeChange;
import vn.hotel.billing.entity.Deposit;
import vn.hotel.billing.entity.Invoice;
import vn.hotel.billing.mapper.InvoiceMapper;
import vn.hotel.billing.payment.DepositPolicy;
import vn.hotel.billing.repository.ChargeChangeRepository;
import vn.hotel.billing.repository.ChargeRepository;
import vn.hotel.billing.repository.DepositRepository;
import vn.hotel.billing.repository.InvoiceRepository;
import vn.hotel.billing.service.BillingService;
import vn.hotel.shared.AnalyticsRange;
import vn.hotel.shared.Event;
import vn.hotel.shared.Events;
import vn.hotel.shared.Guard;

@Service
@Transactional
@RequiredArgsConstructor
public class BillingServiceImpl implements BillingService {
  private final InvoiceRepository invoices;
  private final ChargeRepository charges;
  private final ChargeChangeRepository changes;
  private final InvoiceMapper mapper;
  private final Events events;
  private final DepositRepository deposits;
  private final DepositPolicy policy;

  @Override
  public void handle(String topic, Event event) {
    if (!events.first(event)) return;
    Invoice invoice = invoices.findLockedByBookingId(event.id()).orElseGet(Invoice::new);
    if (invoice.getRev() >= event.revision()) return;
    if (invoice.getDebtAt() != null && "booking.checked-out".equals(topic)) {
      check(event.checkedOutAt() != null && invoice.getCustomer().equals(event.owner())
          && invoice.getRoomTotal() == event.amount());
    }
    invoice.setBookingId(event.id());
    invoice.setCustomer(event.owner());
    invoice.setRoomTotal(event.amount());
    invoice.setRev(event.revision());
    if ("booking.created".equals(topic)) {
      // Older events have no authoritative deadline. Never issue a fresh hold on replay.
      long until = event.holdUntil() == null ? 0 : event.holdUntil();
      long code = ThreadLocalRandom.current().nextLong(100_000_000_000_000L, 1_000_000_000_000_000L);
      Deposit deposit = new Deposit(code, event.id(), policy.amount(event.amount()), policy.percent(), until);
      if (until <= Instant.now().getEpochSecond()) deposit.close(Deposit.Status.EXPIRED);
      invoice.setState(deposit.open() ? "AWAITING_DEPOSIT" : "VOID");
      invoices.saveAndFlush(invoice);
      deposits.save(deposit);
      return;
    }
    var deposit = deposits.findByBookingId(event.id());
    switch (topic) {
      case "booking.cancelled" -> {
        invoice.setCheckedOutOn(null);
        deposit.ifPresent(d -> d.close(d.getExpiresAt() <= Instant.now().getEpochSecond()
            ? Deposit.Status.EXPIRED : Deposit.Status.CANCELLED));
        boolean received = deposit.map(d -> d.getPaymentReference() != null)
            .orElse("PAID".equals(invoice.getState()));
        invoice.setState(deposit.filter(d -> d.getStatus() == Deposit.Status.REFUNDED).isPresent()
            ? "REFUNDED" : received ? "REFUND_PENDING" : "VOID");
      }
      case "booking.checked-out" -> {
        // Use the booking's actual check-out, even when Kafka delivers it on a later day.
        if (event.checkedOutAt() != null) {
          invoice.setCheckedOutOn(Instant.ofEpochSecond(event.checkedOutAt())
              .atZone(AnalyticsRange.ZONE).toLocalDate());
        }
        if (deposit.isEmpty()) invoice.setState("SETTLED");
        else {
          long paid = deposit.get().getStatus() == Deposit.Status.PAID ? deposit.get().getAmount() : 0;
          long total = Math.addExact(invoice.getRoomTotal(), invoice.getExtras());
          invoice.setState(invoice.net(paid) < total ? "BALANCE_DUE" : invoice.net(paid) == total ? "SETTLED" : "REFUND_PENDING");
        }
      }
      case "booking.updated" -> {
        if (invoice.getState() == null) invoice.setState("AWAITING_DEPOSIT");
      }
      default -> throw new IllegalArgumentException();
    }
    invoices.save(invoice);
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  @Override
  public InvoiceResponse invoice(Jwt user, String id) {
    Invoice invoice = invoices.findById(id).orElseThrow();
    require(staff(user) || Guard.userId(user).equals(invoice.getCustomer()));
    return mapper.toResponse(invoice, charges.findByBookingIdAndQuantityGreaterThanOrderByLabelAscIdAsc(id, 0),
        deposits.findByBookingId(id).orElse(null));
  }

  private Invoice editable(Jwt user, String id) {
    require(staff(user));
    // Share the invoice lock with payOS, cash and the check-out freeze.
    Invoice invoice = invoices.findLockedByBookingId(id).orElseThrow();
    check("PAID".equals(invoice.getState()) || "DEPOSIT_PAID".equals(invoice.getState()));
    check(!invoice.isFrozen() && !invoice.isReviewing() && invoice.getPendingCode() == null
        && invoice.getCheckedOutOn() == null);
    return invoice;
  }

  private String requestId(String id, String key) {
    check(key != null && key.matches("[A-Za-z0-9_-]{8,80}"));
    return UUID.nameUUIDFromBytes((id + ":" + key).getBytes(StandardCharsets.UTF_8)).toString();
  }

  @Override
  public void charge(Jwt user, String id, ChargeRequest request) {
    Invoice invoice = editable(user, id);
    String label = request.label().strip();
    int count = request.quantity().intValueExact();
    long price = request.amount().longValueExact();
    check(!label.isBlank() && label.length() <= 120 && count > 0 && count <= 999
        && price > 0 && price <= 100_000_000L);
    String key = requestId(id, request.key());
    var prior = changes.findById(key).orElse(null);
    if (prior != null) {
      check("ADD".equals(prior.getOperation()) && prior.getStaffId().equals(Guard.userId(user))
          && prior.getNewQuantity() - prior.getPreviousQuantity() == count);
      var item = charges.findById(prior.getChargeId()).orElseThrow();
      check(id.equals(item.getBookingId()) && item.getUnitPrice() == price && label.equals(item.getLabel()));
      return;
    }
    // Before V9 the charge ID itself was the only idempotency record.
    var legacy = charges.findById(key).orElse(null);
    if (legacy != null) {
      check(count == 1 && id.equals(legacy.getBookingId()) && legacy.getUnitPrice() == price
          && label.equals(legacy.getLabel().strip()));
      return;
    }
    var item = charges.findFirstByBookingIdAndLabelAndUnitPriceAndQuantityGreaterThanOrderByIdAsc(
        id, label, price, 0).orElseGet(() -> new Charge(key, id, label, price, 0));
    apply(invoice, item, item.getQuantity() + count, user, key, "ADD");
  }

  @Override
  public void changeQuantity(Jwt user, String id, String itemId, int expected, int quantity, String key) {
    Invoice invoice = editable(user, id);
    String request = requestId(id, key);
    var item = charges.findById(itemId).orElseThrow();
    check(id.equals(item.getBookingId()));
    var prior = changes.findById(request).orElse(null);
    if (prior != null) {
      check("SET".equals(prior.getOperation()) && prior.getStaffId().equals(Guard.userId(user))
          && itemId.equals(prior.getChargeId()) && prior.getPreviousQuantity() == expected
          && prior.getNewQuantity() == quantity);
      return;
    }
    check(!charges.existsById(request));
    check(expected > 0 && expected == item.getQuantity() && expected != quantity);
    apply(invoice, item, quantity, user, request, "SET");
  }

  private void apply(Invoice invoice, Charge item, int quantity, Jwt user, String key, String operation) {
    check(quantity >= 0 && quantity <= 999 && item.getUnitPrice() > 0);
    int previous = item.getQuantity();
    long difference = Math.multiplyExact(item.getUnitPrice(), quantity - previous);
    long extras = Math.addExact(invoice.getExtras(), difference);
    long total = Math.addExact(invoice.getRoomTotal(), extras);
    check(extras >= 0);
    if ("DEPOSIT_PAID".equals(invoice.getState())) {
      var deposit = deposits.findByBookingId(invoice.getBookingId()).orElseThrow();
      check(deposit.getStatus() == Deposit.Status.PAID && total >= invoice.net(deposit.getAmount()));
    } else {
      // No payment allocation is available for legacy PAID invoices.
      check(difference > 0);
    }
    invoice.setExtras(extras);
    item.setQuantity(quantity);
    charges.save(item);
    changes.save(new ChargeChange(key, item.getId(), Guard.userId(user), operation, previous, quantity));
  }
}
