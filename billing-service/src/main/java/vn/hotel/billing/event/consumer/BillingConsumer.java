package vn.hotel.billing.event.consumer;

import lombok.RequiredArgsConstructor;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import vn.hotel.billing.service.BillingService;
import vn.hotel.shared.Events;

@Component
@RequiredArgsConstructor
public class BillingConsumer {
  private final BillingService service;
  private final Events events;

  @KafkaListener(
      topics = {"booking.created", "booking.updated", "booking.cancelled", "booking.checked-out"})
  public void receive(ConsumerRecord<String, String> message) {
    service.handle(message.topic(), events.read(message.value()));
  }
}
