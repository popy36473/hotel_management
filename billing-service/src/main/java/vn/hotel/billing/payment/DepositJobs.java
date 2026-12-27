package vn.hotel.billing.payment;

import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import vn.hotel.billing.repository.DepositRepository;

@Component
@RequiredArgsConstructor
public class DepositJobs {
  private static final Logger log = LoggerFactory.getLogger(DepositJobs.class);
  private final DepositRepository deposits;
  private final PaymentProvider provider;
  private final DepositService service;

  @Scheduled(fixedDelay = 10000)
  public void checkLinks() {
    long now = Instant.now().getEpochSecond();
    for (String id : deposits.due(now)) {
      try {
        var d = deposits.findByBookingId(id).orElseThrow();
        PaymentProvider.Remote remote = null;
        boolean cancelled = false;
        if (d.getLinkId() != null && provider.configured()) {
          try {
            remote = provider.lookup(d.getOrderCode());
            if (d.isCancelRequired() && !d.isWebhookPending() && "PENDING".equals(remote.status())
                && (remote.received() == null || remote.received() == 0)
                && remote.code() == d.getOrderCode() && remote.id().equals(d.getLinkId())
                && remote.amount() == d.getAmount()) {
              provider.cancel(d.getLinkId());
              cancelled = true;
            }
          } catch (RuntimeException unavailable) {
            log.warn("payOS link check unavailable for booking {}", id);
          }
        }
        service.reconcile(id, remote, cancelled);
      } catch (RuntimeException failure) {
        log.warn("Deposit reconciliation pending for booking {}", id);
      }
    }
  }
}
