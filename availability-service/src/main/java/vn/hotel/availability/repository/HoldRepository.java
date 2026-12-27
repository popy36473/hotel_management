package vn.hotel.availability.repository;

import jakarta.persistence.LockModeType;
import java.time.OffsetDateTime;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import vn.hotel.availability.entity.Hold;

public interface HoldRepository extends JpaRepository<Hold, String> {
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  Optional<Hold> findLockedById(String id);

  @Query(
      "select count(h)>0 from Hold h where h.roomId=:roomId and (h.confirmed=true or"
          + " h.expires>:now)")
  boolean hasActiveHold(Long roomId, OffsetDateTime now);

  @Modifying
  @Query("delete from Hold h where h.confirmed=false and h.expires<=:now")
  int expire(OffsetDateTime now);
}
