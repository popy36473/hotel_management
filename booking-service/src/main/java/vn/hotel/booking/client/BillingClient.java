package vn.hotel.booking.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.*;

@FeignClient(name = "billing-service")
public interface BillingClient {
  record Debt(long customer, long room, long total, long expected, long staff, String reason, String key) {}

  @PostMapping("/internal/invoices/{id}/freeze-debt")
  Boolean freezeDebt(@PathVariable("id") String id, @RequestBody Debt debt);

  @GetMapping("/internal/invoices/{id}/frozen-debt")
  boolean frozenDebt(@PathVariable("id") String id, @RequestParam("total") long total);

  @GetMapping("/internal/invoices/pending-checkouts")
  java.util.List<String> pendingCheckouts(@RequestParam("after") String after);

  @PostMapping("/internal/invoices/{id}/freeze")
  Boolean freeze(@PathVariable("id") String id, @RequestParam("total") long total);
}
