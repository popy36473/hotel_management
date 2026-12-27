package vn.hotel.availability.client;

import java.util.List;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import vn.hotel.availability.dto.response.RoomResponse;

@FeignClient(name = "hotel-service")
public interface HotelClient {
  @GetMapping("/internal/rooms")
  List<RoomResponse> all();

  @GetMapping("/internal/rooms/{id}")
  RoomResponse room(@PathVariable("id") Long id);
}
