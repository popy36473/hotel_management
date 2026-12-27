package vn.hotel.booking.dto.response;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

public record BookingAnalytics(
    LocalDate from, LocalDate to, LocalDate today,
    Map<String, Long> current, Map<String, Long> previous,
    List<Daily> daily, List<Night> nights,
    List<RoomType> topTypes, long unclassified, long inUse,
    List<Stay> latest) {
  public record Daily(LocalDate date, long count) {}
  public record Night(LocalDate date, Long used) {}
  public record RoomType(String name, long count) {}
  public record Stay(String id, long customer, String roomNumber, String state,
                     LocalDate arrival, LocalDate departure, OffsetDateTime created) {}
  public record Availability(LocalDate today, long free, long held, long reserved) {}
  public record Desk(LocalDate today, List<Stay> arrivals, List<Stay> departures,
                     Map<Long, String> names, boolean namesUnavailable) {}
}
