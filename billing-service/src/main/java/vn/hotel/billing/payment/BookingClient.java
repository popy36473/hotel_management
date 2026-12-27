package vn.hotel.billing.payment;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.*;

@FeignClient(name = "booking-service")
public interface BookingClient {
  @GetMapping("/internal/bookings/{id}/checked-in-total")
  Long checkedInTotal(@PathVariable("id") String id, @RequestHeader("X-Internal") String internal);
}
