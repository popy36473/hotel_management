package vn.hotel.booking.event.consumer;

import lombok.RequiredArgsConstructor;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import vn.hotel.booking.service.BookingService;
import vn.hotel.shared.Events;

@Component
@RequiredArgsConstructor
public class BookingConsumer {
  private final BookingService service;
  private final Events events;

  @KafkaListener(topics = {"payment.succeeded", "payment.failed"})
  public void receive(ConsumerRecord<String, String> message) {
    var event = events.read(message.value());
    String expected = event.fail() ? "payment.failed" : "payment.succeeded";
    if (!expected.equals(message.topic()) || !event.id().equals(message.key())) {
      throw new IllegalArgumentException("Payment event does not match its Kafka topic or booking key");
    }
    service.payment(event);
  }
}
