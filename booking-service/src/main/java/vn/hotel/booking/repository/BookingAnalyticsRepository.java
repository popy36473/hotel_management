package vn.hotel.booking.repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.TreeMap;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import vn.hotel.booking.dto.response.BookingAnalytics;
import vn.hotel.booking.dto.response.BookingAnalytics.*;
import vn.hotel.shared.AnalyticsRange;

@Repository
@RequiredArgsConstructor
public class BookingAnalyticsRepository {
  private final JdbcTemplate db;
  private static final String STAY = """
      select id, customer, booked_number, state, arrival, departure, created from bookings
      """;

  public Set<Long> occupied() {
    return new HashSet<>(db.queryForList(
        "select distinct room_id from bookings where state='CHECKED_IN'", Long.class));
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ, timeout = 5)
  public BookingAnalytics summary(AnalyticsRange range) {
    var today = AnalyticsRange.today();
    var current = new HashMap<String, Long>();
    var previous = new HashMap<String, Long>();
    var trend = new TreeMap<LocalDate, Long>();
    db.query("""
        select cast(created at time zone 'Asia/Ho_Chi_Minh' as date) as booked_on, state, count(*)
        from bookings where created>=? and created<?
        group by cast(created at time zone 'Asia/Ho_Chi_Minh' as date), state
        """, rs -> {
          var date = rs.getObject(1, LocalDate.class);
          boolean earlier = date.isBefore(range.from());
          long count = rs.getLong(3);
          (earlier ? previous : current).merge(rs.getString(2), count, Long::sum);
          if (!earlier) trend.merge(date, count, Long::sum);
        }, range.start(), range.end());

    var start = range.from().atStartOfDay(AnalyticsRange.ZONE).toOffsetDateTime();
    var types = db.query("""
        select booked_type, count(*) as bookings_count from bookings
        where created>=? and created<? and state in ('CONFIRMED','CHECKED_IN','CHECKED_OUT')
        group by booked_type order by bookings_count desc, booked_type
        """, (rs, index) -> new RoomType(rs.getString(1), rs.getLong(2)), start, range.end());
    var top = types.stream().filter(t -> t.name() != null).limit(5).toList();
    long missing = types.stream().filter(t -> t.name() == null).mapToLong(RoomType::count).sum();

    var latest = db.query(STAY + "where created>=? and created<? order by created desc, id limit 5",
        this::stay, start, range.end());
    long inUse = db.queryForObject(
        "select count(distinct room_id) from bookings where state='CHECKED_IN'", Long.class);
    return new BookingAnalytics(range.from(), range.to(), today, current, previous,
        trend.entrySet().stream().map(e -> new Daily(e.getKey(), e.getValue())).toList(),
        nights(range), top, missing, inUse, latest);
  }

  public List<Stay> arrivals(LocalDate today) {
    return db.query(STAY + "where arrival=? and state='CONFIRMED' order by created, id limit 5",
        this::stay, today);
  }

  public List<Stay> departures(LocalDate today) {
    return db.query(STAY + "where departure=? and state='CHECKED_IN' order by created, id limit 5",
        this::stay, today);
  }

  private Stay stay(ResultSet rs, int index) throws SQLException {
    return new Stay(rs.getString(1), rs.getLong(2), rs.getString(3), rs.getString(4),
        rs.getObject(5, LocalDate.class), rs.getObject(6, LocalDate.class),
        rs.getObject(7, OffsetDateTime.class));
  }

  private List<Night> nights(AnalyticsRange range) {
    // One bounded date spine for both periods. Count a room at most once per night.
    // An ongoing stay includes tonight. A check-out releases the departure night.
    var start = range.previousFrom();
    var dates = start.datesUntil(range.to().plusDays(1)).toList();
    String values = String.join(",", Collections.nCopies(dates.size(), "(cast(? as date))"));
    // Restrict stays once, before joining them to each day of both periods.
    var params = new ArrayList<>(dates);
    params.add(range.to());
    params.add(start);
    params.add(start);
    String sql = """
        select d.night_date,
          case when count(case when b.id is not null and (b.checked_in_on is null or
            (b.state='CHECKED_OUT' and b.checked_out_on is null)) then 1 end)>0
            then null else count(distinct b.room_id) end
        from (values %s) as d(night_date)
        left join (
          select id, room_id, state, arrival, departure, checked_in_on, checked_out_on
          from bookings where coalesce(checked_in_on, arrival)<=?
            and (state='CHECKED_IN' or (state='CHECKED_OUT' and
              (checked_out_on>? or (checked_out_on is null and departure>?))))
        ) b on coalesce(b.checked_in_on,b.arrival)<=d.night_date
          and (b.state='CHECKED_IN' or coalesce(b.checked_out_on,b.departure)>d.night_date)
        group by d.night_date order by d.night_date
        """.formatted(values);
    return db.query(sql, (rs, index) -> new Night(rs.getObject(1, LocalDate.class),
        rs.getObject(2, Long.class)), params.toArray());
  }
}
