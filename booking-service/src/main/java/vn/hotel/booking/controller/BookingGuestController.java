package vn.hotel.booking.controller;

import static org.springframework.http.HttpStatus.OK;
import static org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE;

import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import vn.hotel.booking.client.GuestClient;
import vn.hotel.booking.dto.response.GuestContact;
import vn.hotel.booking.repository.BookingRepository;
import vn.hotel.shared.Guard;
import vn.hotel.shared.dto.response.ApiResponse;

@RestController
@RequiredArgsConstructor
public class BookingGuestController {
  private final BookingRepository bookings;
  private final GuestClient guests;

  @GetMapping("/api/bookings/guest-contacts")
  public ResponseEntity<ApiResponse<List<GuestContact>>> contacts(
      @AuthenticationPrincipal Jwt user, @RequestParam List<String> ids) {
    Guard.require(Guard.staff(user));
    if (ids.isEmpty() || ids.size() > 50
        || ids.stream().anyMatch(id -> !UUID.fromString(id).toString().equals(id)))
      throw new IllegalArgumentException();

    // Resolve guests from the requested stays. Never accept account IDs from the browser.
    var customers = bookings.customerIdsForBookings(ids);
    if (customers.isEmpty()) return ApiResponse.success(OK, List.of());
    try {
      var contacts = guests.contacts(customers);
      if (contacts == null || contacts.stream().anyMatch(c -> c == null || c.id() == null || !customers.contains(c.id())))
        throw new ResponseStatusException(SERVICE_UNAVAILABLE);
      return ApiResponse.success(OK, contacts);
    } catch (feign.FeignException | ResponseStatusException unavailable) {
      // An internal authentication failure must not end the staff member's session.
      throw new ResponseStatusException(SERVICE_UNAVAILABLE);
    }
  }
}
