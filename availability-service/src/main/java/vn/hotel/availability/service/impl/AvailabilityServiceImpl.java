package vn.hotel.availability.service.impl;

import static org.springframework.http.HttpStatus.CONFLICT;
import static vn.hotel.shared.Guard.check;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import vn.hotel.availability.client.HotelClient;
import vn.hotel.availability.dto.response.RoomResponse;
import vn.hotel.availability.entity.Hold;
import vn.hotel.availability.entity.Night;
import vn.hotel.availability.repository.HoldRepository;
import vn.hotel.availability.repository.NightRepository;
import vn.hotel.availability.service.AvailabilityService;
import vn.hotel.shared.Stay;

@Service
@Transactional
@RequiredArgsConstructor
public class AvailabilityServiceImpl implements AvailabilityService {
  private final HoldRepository holds;
  private final NightRepository nights;
  private final HotelClient hotel;

  @Transactional(readOnly = true)
  @Override
  public List<RoomResponse> search(
      LocalDate arrival, LocalDate departure, int capacity, String type) {
    Stay.nightsBetween(arrival, departure);
    if (arrival.isBefore(LocalDate.now()) || capacity < 1) throw new IllegalArgumentException();
    Set<Long> occupied = nights.occupied(arrival, departure);
    return hotel.all().stream()
        .filter(
            r ->
                "ACTIVE".equals(r.status())
                    && !occupied.contains(r.id())
                    && r.capacity() >= capacity
                    && (type == null || type.equalsIgnoreCase(r.roomType())))
        .toList();
  }

  @Override
  public void hold(String id, Stay stay) {
    stay.nights();
    var current = holds.findLockedById(id);
    if (current.isEmpty()) {
      check("ACTIVE".equals(hotel.room(stay.roomId()).status()));
      holds.saveAndFlush(new Hold(id, stay.roomId(), OffsetDateTime.now().plusMinutes(15), false));
    } else {
      check(current.get().getRoomId().equals(stay.roomId()));
      nights.clearBooking(id);
    }
    // INSERT từng đêm. Khóa chính (room_id, stay_date) ngăn hai đơn cùng chiếm một đêm.
    stay.arrival()
        .datesUntil(stay.departure())
        .forEach(date -> nights.insert(new Night(stay.roomId(), date, id)));
  }

  @Override
  public void confirm(String id) {
    Hold hold = holds.findLockedById(id).orElseThrow(() -> new ResponseStatusException(CONFLICT));
    check(hold.isConfirmed() || hold.getExpires().isAfter(OffsetDateTime.now()));
    hold.setConfirmed(true);
  }

  @Override
  public void release(String id) {
    holds.findLockedById(id).ifPresent(holds::delete);
  }

  @Override
  public void expire() {
    holds.expire(OffsetDateTime.now());
  }
}
