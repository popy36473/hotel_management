package vn.hotel.booking.client;

import java.time.LocalDate;
import java.util.List;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import vn.hotel.shared.RoomBlock;
import vn.hotel.shared.Stay;

@FeignClient(name = "availability-service")
public interface AvailabilityClient {
  @GetMapping("/internal/analytics/blocks")
  List<RoomBlock> blocks(@RequestParam("day") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate day);

  @PutMapping("/internal/holds/{id}")
  void hold(@PathVariable("id") String id, @RequestBody Stay stay);

  @PostMapping("/internal/holds/{id}/confirm")
  void confirm(@PathVariable("id") String id);

  @DeleteMapping("/internal/holds/{id}")
  void release(@PathVariable("id") String id);
}
