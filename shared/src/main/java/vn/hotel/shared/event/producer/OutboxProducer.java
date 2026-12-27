package vn.hotel.shared.event.producer;

import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Chỉ xóa sự kiện khỏi outbox sau khi broker xác nhận đã nhận. */
@Component
public class OutboxProducer {
  private final JdbcTemplate db;
  private final KafkaTemplate<String, String> broker;

  public OutboxProducer(JdbcTemplate db, KafkaTemplate<String, String> broker) {
    this.db = db;
    this.broker = broker;
  }

  @Scheduled(fixedDelay = 500)
  void flush() {
    for (var row : db.queryForList("select * from outbox order by seq limit 30")) {
      try {
        broker
            .send(
                (String) row.get("topic"),
                (String) row.get("entity_id"),
                (String) row.get("payload"))
            .get(5, java.util.concurrent.TimeUnit.SECONDS);
        db.update("delete from outbox where seq=?", row.get("seq"));
      } catch (Exception e) {
        LoggerFactory.getLogger(OutboxProducer.class)
            .warn("Pending outbox row {}", row.get("seq"), e);
        break;
      }
    }
  }
}
