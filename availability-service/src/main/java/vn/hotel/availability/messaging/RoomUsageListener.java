package vn.hotel.availability.messaging;

import java.time.OffsetDateTime;
import lombok.RequiredArgsConstructor;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;
import vn.hotel.availability.repository.HoldRepository;
import vn.hotel.shared.RoomUsage;

@Component
@RequiredArgsConstructor
public class RoomUsageListener {
  private final HoldRepository holds;
  private final KafkaTemplate<String, String> kafka;

  @KafkaListener(topics = RoomUsage.QUERY)
  public void check(ConsumerRecord<String, String> query) {
    if (query.key() != null && query.key().startsWith(RoomUsage.OCCUPANCY)) return;
    boolean busy = holds.hasActiveHold(Long.valueOf(query.value()), OffsetDateTime.now());
    kafka.send(RoomUsage.HOLDS, query.key(), busy ? RoomUsage.BUSY : RoomUsage.FREE);
  }
}
