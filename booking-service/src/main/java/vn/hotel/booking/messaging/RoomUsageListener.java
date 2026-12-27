package vn.hotel.booking.messaging;

import java.util.List;
import lombok.RequiredArgsConstructor;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;
import vn.hotel.booking.repository.BookingRepository;
import vn.hotel.shared.RoomUsage;

@Component
@RequiredArgsConstructor
public class RoomUsageListener {
  private final BookingRepository bookings;
  private final KafkaTemplate<String, String> kafka;

  @KafkaListener(topics = RoomUsage.QUERY)
  public void check(ConsumerRecord<String, String> query) {
    Long roomId = Long.valueOf(query.value());
    boolean busy;
    if (query.key() != null && query.key().startsWith(RoomUsage.OCCUPANCY)) {
      try {
        busy = bookings.lockStayStates(roomId).contains("CHECKED_IN");
      } catch (org.springframework.dao.PessimisticLockingFailureException inProgress) {
        busy = true;
      }
    } else {
      busy = bookings.existsByRoomIdAndStateIn(roomId, List.of("PENDING", "CONFIRMED", "CHECKED_IN"));
    }
    kafka.send(RoomUsage.BOOKINGS, query.key(), busy ? RoomUsage.BUSY : RoomUsage.FREE);
  }
}
