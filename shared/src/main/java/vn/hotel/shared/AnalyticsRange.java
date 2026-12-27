package vn.hotel.shared;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;

/** Inclusive hotel dates. Timestamp queries use [start, end) in the hotel time zone. */
public record AnalyticsRange(LocalDate from, LocalDate to) {
  public static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

  public AnalyticsRange {
    if (from == null || to == null || from.getYear() < 1 || from.isAfter(to)
        || to.isAfter(today()) || ChronoUnit.DAYS.between(from, to) >= 366)
      throw new IllegalArgumentException("Invalid dashboard period");
  }

  public static LocalDate today() {
    return LocalDate.now(ZONE);
  }

  public LocalDate previousFrom() {
    return from.minusDays(ChronoUnit.DAYS.between(from, to) + 1);
  }

  public OffsetDateTime start() {
    return previousFrom().atStartOfDay(ZONE).toOffsetDateTime();
  }

  public OffsetDateTime end() {
    return to.plusDays(1).atStartOfDay(ZONE).toOffsetDateTime();
  }
}
