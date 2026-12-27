package vn.hotel.availability.controller;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.hotel.availability.repository.NightRepository;
import vn.hotel.shared.RoomBlock;

@RestController
@RequiredArgsConstructor
public class RoomBlockController {
  private final NightRepository nights;

  @GetMapping("/internal/analytics/blocks")
  public List<RoomBlock> blocks(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate day) {
    return nights.blocks(day, OffsetDateTime.now());
  }
}
