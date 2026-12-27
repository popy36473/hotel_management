package vn.hotel.notification.event.consumer;

import lombok.RequiredArgsConstructor;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import vn.hotel.notification.service.NotificationService;
import vn.hotel.shared.Events;

@Component
@RequiredArgsConstructor
public class NotificationConsumer {
  private final NotificationService service;
  private final Events events;

  @KafkaListener(
      topics = {
        "booking.confirmed",
        "booking.cancelled",
        "booking.checked-in",
        "booking.checked-out",
        "payment.succeeded",
        "payment.failed",
        "booking.reminder"
      })
  public void receive(ConsumerRecord<String, String> message) {
    service.recordNotice(message.topic(), events.read(message.value()));
  }
}
