package vn.hotel.billing.payment;

import static org.springframework.http.HttpStatus.*;
import static vn.hotel.billing.entity.Deposit.Status.*;
import static vn.hotel.shared.Guard.*;

import java.net.URI;
import java.time.Instant;
import java.time.OffsetDateTime;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import vn.hotel.billing.dto.response.DepositResponse;
import vn.hotel.billing.entity.Deposit;
import vn.hotel.billing.entity.Invoice;
import vn.hotel.billing.repository.DepositRepository;
import vn.hotel.billing.repository.InvoiceRepository;
import vn.hotel.shared.Event;
import vn.hotel.shared.Events;

@Service
@Slf4j
@RequiredArgsConstructor
@Transactional
public class DepositService {
  private final InvoiceRepository invoices;
  private final DepositRepository deposits;
  private final PaymentProvider provider;
  private final Events events;
  private final FinalPaymentService finals;

  private static long now() {
    return Instant.now().getEpochSecond();
  }

  private DepositResponse response(Deposit d, boolean checkout) {
    var status = d.open() && now() >= d.getExpiresAt() ? EXPIRED : d.getStatus();
    return new DepositResponse(d.getBookingId(), d.getOrderCode(), d.getAmount(), d.getDepositPercent(),
        d.getExpiresAt(), status, provider.configured(), checkout && status == PENDING && !d.isWebhookPending() ? d.getCheckoutUrl() : null,
        d.isWebhookPending());
  }

  @Transactional(readOnly = true)
  public DepositResponse status(Jwt user, String id) {
    Invoice invoice = invoices.findById(id).orElseThrow();
    require(staff(user) || userId(user).equals(invoice.getCustomer()));
    return response(deposits.findByBookingId(id).orElseThrow(), false);
  }

  // All deposit writes take the same invoice lock as the booking event consumer.
  @Transactional(timeout = 12)
  public DepositResponse checkout(Jwt user, String id) {
    Invoice invoice = invoices.findLockedByBookingId(id).orElseThrow();
    require(userId(user).equals(invoice.getCustomer()));
    Deposit d = deposits.findByBookingId(id).orElseThrow();
    check(d.open() && !d.isWebhookPending() && "AWAITING_DEPOSIT".equals(invoice.getState()) && d.getExpiresAt() > now());
    if (!provider.configured()) throw new ResponseStatusException(SERVICE_UNAVAILABLE);
    if (d.getStatus() == PENDING) return response(d, true);

    PaymentProvider.Link link;
    try {
      link = provider.create(d.getOrderCode(), d.getAmount(), id, d.getExpiresAt());
      URI url = URI.create(link.url());
      if (!"https".equals(url.getScheme()) || !"pay.payos.vn".equalsIgnoreCase(url.getHost())
          || url.getUserInfo() != null || url.getPort() != -1 || link.id() == null || link.id().isBlank()
          || d.getOrderCode() != link.code() || d.getAmount() != link.amount()
          || !"VND".equals(link.currency()) || !"PENDING".equals(link.status())) {
        throw new IllegalArgumentException();
      }
    } catch (RuntimeException unavailable) {
      throw new ResponseStatusException(SERVICE_UNAVAILABLE);
    }
    d.setLinkId(link.id());
    d.setCheckoutUrl(link.url());
    d.setStatus(PENDING);
    d.setNextCheck(Math.min(now() + 20, d.getExpiresAt()));
    return response(d, true);
  }

  public void webhook(String body) {
    if (!provider.configured()) throw new ResponseStatusException(SERVICE_UNAVAILABLE);
    PaymentProvider.Receipt receipt = provider.verify(body);
    if (receipt.code() >= 1_000_000_000_000_000L) {
      finals.receive(receipt);
      return;
    }
    // Registration probes have a valid signature but no local payment.
    var id = deposits.bookingFor(receipt.code());
    if (id.isEmpty()) {
      log.info("Signed payOS webhook has no local order; acknowledged without credit");
      return;
    }
    if (!receipt.successful() || !"VND".equals(receipt.currency()) || receipt.reference() == null
        || receipt.reference().isBlank() || receipt.reference().length() > 128) {
      log.warn("payOS webhook rejected at payment validation");
      throw new ResponseStatusException(BAD_REQUEST);
    }
    Invoice invoice = invoices.findLockedByBookingId(id.get()).orElseThrow();
    Deposit d = deposits.findByBookingId(id.get()).orElseThrow();
    check(d.getOrderCode() == receipt.code() && receipt.amount() > 0
        && d.getLinkId() != null && d.getLinkId().equals(receipt.linkId()));
    if (receipt.reference().equals(d.getPaymentReference())) {
      check(d.getAmount() == receipt.amount());
      return;
    }
    d.setWebhookPending(false);
    if (d.getPaymentReference() != null || d.getAmount() != receipt.amount()) {
      // A second transfer or a different amount never confirms the booking.
      if (deposits.recordUnexpected(receipt.code(), receipt.reference(), receipt.amount(), receipt.linkId()) == 1) {
        invoice.setReviewing(true);
        if (d.open()) {
          d.close(FAILED);
          d.setCancelRequired(false);
          invoice.setState("VOID");
          publish(invoice, d, true);
        }
      }
      return;
    }
    d.setPaymentReference(receipt.reference());
    d.setCheckoutUrl(null);
    d.setCancelRequired(false);
    if (d.getStatus() != PENDING || now() >= d.getExpiresAt()
        || !"AWAITING_DEPOSIT".equals(invoice.getState())) {
      d.setStatus(REVIEW);
      invoice.setState("REFUND_PENDING");
      return;
    }
    d.setStatus(PAID);
    d.setCreditedAt(OffsetDateTime.now());
    invoice.setState("DEPOSIT_PAID");
    publish(invoice, d, false);
  }

  private void publish(Invoice invoice, Deposit d, boolean failed) {
    events.send(failed ? "payment.failed" : "payment.succeeded",
        Event.of(d.getBookingId(), invoice.getCustomer(), invoice.getRev(), d.getAmount(), failed)
            .withHoldUntil(d.getExpiresAt()));
  }

  // The worker performs network calls outside this transaction. Recheck after reacquiring the lock.
  public void reconcile(String id, PaymentProvider.Remote remote, boolean cancelled) {
    Invoice invoice = invoices.findLockedByBookingId(id).orElseThrow();
    Deposit d = deposits.findByBookingId(id).orElseThrow();
    if (!d.open() && !d.isCancelRequired()) return;
    long time = now();
    if (remote != null) {
      check(remote.code() == d.getOrderCode() && remote.amount() == d.getAmount()
          && remote.id().equals(d.getLinkId()));
    }
    String state = remote == null ? "" : remote.status();
    boolean observedPayment = "PAID".equals(state)
        || (remote != null && remote.received() != null && remote.received() > 0);
    if (observedPayment && d.getPaymentReference() == null) {
      d.setWebhookPending(true);
      d.setCheckoutUrl(null);
    }
    boolean closed = cancelled || "CANCELLED".equals(state) || "EXPIRED".equals(state)
        || "FAILED".equals(state);
    if (d.open() && (time >= d.getExpiresAt() || closed)) {
      d.close(time >= d.getExpiresAt() || "EXPIRED".equals(state) ? EXPIRED
          : "FAILED".equals(state) ? FAILED : CANCELLED);
      invoice.setState("VOID");
      publish(invoice, d, true);
    }
    if (closed || observedPayment || d.isWebhookPending()) d.setCancelRequired(false);
    d.setNextCheck(d.open() ? Math.min(time + 30, d.getExpiresAt()) : time + 30);
  }
}
