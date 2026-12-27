package vn.hotel.booking.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import vn.hotel.booking.repository.BookingRepository;
import vn.hotel.shared.Guard;

@RestController
@RequiredArgsConstructor
public class StayBillingController {
  private final BookingRepository bookings;

  @GetMapping("/internal/bookings/{id}/checked-in-total")
  public long total(@PathVariable String id) {
    var stay = bookings.findById(id).orElseThrow();
    Guard.check("CHECKED_IN".equals(stay.getState()));
    return stay.getTotal();
  }
}
