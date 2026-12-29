package vn.hotel.booking.scheduler;

import java.util.List;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import vn.hotel.booking.client.BillingClient;
import vn.hotel.booking.service.BookingService;

/** Both paid and admin-authorized debt freezes remain here until booking.checked-out is consumed. */
@Slf4j
@Component
@RequiredArgsConstructor
public class CheckoutRecovery {
  private final BillingClient billing;
  private final BookingService bookings;
  private String after = "";

  @Scheduled(initialDelay = 30000, fixedDelay = 30000)
  public void retry() {
    List<String> ids;
    try {
      ids = billing.pendingCheckouts(after);
    } catch (RuntimeException unavailable) {
      log.warn("Checkout recovery could not reach Billing ({})", unavailable.getClass().getSimpleName());
      return;
    }
    if (ids.isEmpty()) {
      after = "";
      return;
    }
    for (String id : ids) {
      try {
        bookings.resumeFrozenCheckout(id);
      } catch (RuntimeException failure) {
        log.warn("Checkout {} still pending ({})", id, failure.getClass().getSimpleName());
      }
    }
    // Move past failures so a single bad invoice cannot starve later stays.
    after = ids.getLast();
  }
}
