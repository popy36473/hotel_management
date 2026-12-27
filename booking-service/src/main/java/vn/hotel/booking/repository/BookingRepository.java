package vn.hotel.booking.repository;

import jakarta.persistence.LockModeType;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;
import vn.hotel.booking.dto.response.DeskStay;
import vn.hotel.booking.entity.Booking;

public interface BookingRepository extends JpaRepository<Booking, String> {
  @Query("select distinct b.customer from Booking b where b.id in :ids")
  Set<Long> customerIdsForBookings(List<String> ids);

  boolean existsByRoomIdAndStateIn(Long roomId, List<String> states);

  // Hotel holds the room lock while asking Booking. Never wait on a check-in which itself
  // needs that lock. A locked candidate means we cannot safely declare the room vacant.
  @Transactional
  @Query(value = """
      select state from bookings
      where room_id = :roomId and state in ('CONFIRMED', 'CHECKED_IN')
      for update nowait
      """, nativeQuery = true)
  List<String> lockStayStates(Long roomId);

  @Query("""
      select new vn.hotel.booking.dto.response.DeskStay(b.id, b.roomId, b.state, b.arrival, b.departure)
      from Booking b where b.state = 'CHECKED_IN'
        or (b.state = 'CONFIRMED' and b.arrival <= :today and b.departure > :today)
      """)
  List<DeskStay> deskStays(LocalDate today);

  Optional<Booking> findByCustomerAndRequestKey(Long customer, String key);

  List<Booking> findByCustomer(Long customer);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  Optional<Booking> findLockedById(String id);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  List<Booking> findByStateAndCreatedBefore(String state, OffsetDateTime created);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  List<Booking> findByStateAndArrivalAndRemindedFalse(String state, LocalDate arrival);
}
