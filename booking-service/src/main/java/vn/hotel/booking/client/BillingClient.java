package vn.hotel.booking.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.*;

@FeignClient(name = "billing-service")
public interface BillingClient {
  @GetMapping("/internal/invoices/pending-checkouts")
  java.util.List<String> pendingCheckouts(@RequestParam("after") String after);

  @PostMapping("/internal/invoices/{id}/freeze")
  Boolean freeze(@PathVariable("id") String id, @RequestParam("total") long total);
}
