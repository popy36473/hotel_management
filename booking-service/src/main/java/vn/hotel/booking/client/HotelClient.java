package vn.hotel.booking.client;

import java.util.Set;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestParam;
import vn.hotel.booking.dto.response.RoomPrice;

@FeignClient(name = "hotel-service")
public interface HotelClient {
  @GetMapping("/internal/analytics/active-rooms")
  Set<Long> activeRoomIds();

  @PutMapping("/internal/rooms/{id}/cleaning")
  void requestCleaning(@PathVariable("id") Long id, @RequestParam("bookingId") String bookingId);

  @GetMapping("/internal/rooms/{id}")
  RoomPrice room(@PathVariable("id") Long id);
}
