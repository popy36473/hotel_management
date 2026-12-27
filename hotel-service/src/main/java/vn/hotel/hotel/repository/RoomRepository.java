package vn.hotel.hotel.repository;

import jakarta.persistence.LockModeType;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.*;
import vn.hotel.hotel.entity.Room;

public interface RoomRepository extends JpaRepository<Room, Long>, JpaSpecificationExecutor<Room> {
  @Query(value = "select room_id from checkout_cleaning where booking_id = :bookingId", nativeQuery = true)
  Optional<Long> cleaningRoom(String bookingId);

  @Modifying
  @Query(value = "insert into checkout_cleaning(booking_id,room_id) values (:bookingId,:roomId)", nativeQuery = true)
  void recordCleaning(String bookingId, Long roomId);

  @Modifying
  @Query(value = "insert into capacity_changes(business_day,room_delta) values (:day,:delta)", nativeQuery = true)
  void recordCapacity(LocalDate day, int delta);

  boolean existsByRoomNumber(String roomNumber);

  boolean existsByRoomNumberAndIdNot(String roomNumber, Long id);

  boolean existsByRoomTypeIdAndDeletedFalse(Long roomTypeId);

  @Override
  @EntityGraph(attributePaths = "roomType")
  Page<Room> findAll(Specification<Room> spec, Pageable pageable);

  @Override
  @EntityGraph(attributePaths = "roomType")
  List<Room> findAll(Specification<Room> spec, Sort sort);

  @EntityGraph(attributePaths = "roomType")
  Optional<Room> findByIdAndDeletedFalse(Long id);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  Optional<Room> findLockedByIdAndDeletedFalse(Long id);

  @Lock(LockModeType.PESSIMISTIC_READ)
  Optional<Room> findBookableByIdAndDeletedFalse(Long id);
}
