package vn.hotel.billing.mapper;

import java.time.Instant;
import java.util.List;
import org.mapstruct.Mapper;
import vn.hotel.billing.dto.response.ChargeResponse;
import vn.hotel.billing.dto.response.InvoiceResponse;
import vn.hotel.billing.entity.Charge;
import vn.hotel.billing.entity.Deposit;
import vn.hotel.billing.entity.Invoice;

@Mapper(componentModel = "spring", uses = ChargeMapper.class)
public interface InvoiceMapper {
  List<ChargeResponse> chargeResponses(List<Charge> items);

  default InvoiceResponse toResponse(Invoice invoice, List<Charge> items, Deposit deposit) {
    long total = Math.addExact(invoice.getRoomTotal(), invoice.getExtras());
    var status = deposit == null ? null : deposit.getStatus();
    // Match the deposit status API while the expiry job is still pending.
    if (deposit != null && deposit.open() && deposit.getExpiresAt() <= Instant.now().getEpochSecond()) {
      status = Deposit.Status.EXPIRED;
    }
    long paid = status == Deposit.Status.PAID ? deposit.getAmount() : 0L;
    long received = deposit != null && deposit.getPaymentReference() != null
        && (status == Deposit.Status.REFUNDED || status == Deposit.Status.REVIEW) ? deposit.getAmount() : paid;
    long difference = invoice.remaining(received);
    boolean knownBalance = status == Deposit.Status.PAID || status == Deposit.Status.WAITING
        || status == Deposit.Status.PENDING;
    // Legacy PAID has no allocation history. Do not invent a deposit or a collectible balance.
    Long due = switch (invoice.getState()) {
      case "SETTLED", "VOID", "REFUNDED", "REFUND_PENDING" -> 0L;
      case "AWAITING_DEPOSIT", "DEPOSIT_PAID", "BALANCE_DUE" ->
          knownBalance ? Math.max(0L, difference) : null;
      default -> null;
    };
    return new InvoiceResponse(invoice.getBookingId(), invoice.getCustomer(), invoice.getRoomTotal(),
        invoice.getExtras(), invoice.getState(), invoice.getRev(), total, chargeResponses(items),
        status == null ? null : status.name(), paid, due, Math.max(0L, -difference),
        invoice.net(received), invoice.getRefunded(), invoice.isFrozen(), invoice.isReviewing() || (deposit != null && deposit.isWebhookPending()),
        invoice.getPendingCode() != null);
  }
}
