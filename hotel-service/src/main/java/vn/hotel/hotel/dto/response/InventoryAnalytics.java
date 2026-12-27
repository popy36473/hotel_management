package vn.hotel.hotel.dto.response;

import java.time.LocalDate;
import java.util.List;

public record InventoryAnalytics(long total, long active, long maintenance, long cleaning, long inactive,
                                 LocalDate trackingSince, List<Capacity> nights) {
  public record Capacity(LocalDate date, long available) {}
}
