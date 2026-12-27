package vn.hotel.availability.repository;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Set;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import vn.hotel.availability.entity.Night;
import vn.hotel.availability.entity.NightId;
import vn.hotel.shared.RoomBlock;

public interface NightRepository extends JpaRepository<Night, NightId>, NightInsert {
  @Query("""
      select new vn.hotel.shared.RoomBlock(n.roomId, h.confirmed)
      from Night n join Hold h on n.bookingId=h.id
      where n.stayDate=:day and (h.confirmed=true or h.expires>:now)
      """)
  List<RoomBlock> blocks(LocalDate day, OffsetDateTime now);

  @Modifying
  @Query("delete from Night n where n.bookingId=:id")
  int clearBooking(String id);

  @Query(
      "select distinct n.roomId from Night n where n.stayDate>=:arrival and n.stayDate<:departure")
  Set<Long> occupied(LocalDate arrival, LocalDate departure);
}
