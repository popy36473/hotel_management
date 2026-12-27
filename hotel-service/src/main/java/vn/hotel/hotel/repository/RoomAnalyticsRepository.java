package vn.hotel.hotel.repository;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import vn.hotel.hotel.dto.response.InventoryAnalytics;
import vn.hotel.hotel.dto.response.InventoryAnalytics.Capacity;
import vn.hotel.shared.AnalyticsRange;

@Repository
@RequiredArgsConstructor
public class RoomAnalyticsRepository {
  private final JdbcTemplate db;

  public List<Long> activeRoomIds() {
    return db.queryForList("select id from rooms where deleted=false and status='ACTIVE'", Long.class);
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ, timeout = 5)
  public InventoryAnalytics summary(AnalyticsRange range) {
    var to = range.to();
    // Sum deltas before filtering the date window. A missing date before the first
    // measurement is unknown, and must not be interpreted as zero rooms.
    var changes = db.query("""
        select counted_on, sum(sum(room_delta)) over (order by counted_on) as available
        from (select greatest(business_day, cast(? as date)) as counted_on, room_delta
              from capacity_changes where business_day<=?) changes
        group by counted_on order by counted_on
        """, (rs, index) -> new Capacity(rs.getObject(1, LocalDate.class), rs.getLong(2)),
        range.previousFrom(), to);
    var nights = new ArrayList<Capacity>();
    int next = 0;
    for (var date = range.previousFrom(); !date.isAfter(to); date = date.plusDays(1)) {
      while (next < changes.size() && !changes.get(next).date().isAfter(date)) next++;
      if (next > 0) nights.add(new Capacity(date, changes.get(next - 1).available()));
    }
    return db.queryForObject("""
        select count(*), count(case when status='ACTIVE' then 1 end),
          count(case when status='MAINTENANCE' then 1 end),
          count(case when status='CLEANING' then 1 end),
          count(case when status='INACTIVE' then 1 end),
          (select min(business_day) from capacity_changes)
        from rooms where deleted=false
        """, (rs, index) -> new InventoryAnalytics(rs.getLong(1), rs.getLong(2), rs.getLong(3),
            rs.getLong(4), rs.getLong(5), rs.getObject(6, LocalDate.class), nights));
  }
}
