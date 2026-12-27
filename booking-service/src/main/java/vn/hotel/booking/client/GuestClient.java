package vn.hotel.booking.client;

import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import vn.hotel.booking.dto.response.GuestContact;

@FeignClient(name = "guest-service")
public interface GuestClient {
  @PostMapping("/internal/guests/contacts")
  List<GuestContact> contacts(@RequestBody Set<Long> ids);

  @PostMapping("/internal/analytics/guest-names")
  Map<Long, String> names(@RequestBody Set<Long> ids);

  @GetMapping("/internal/guests/{id}")
  boolean ready(@PathVariable("id") Long id);
}
