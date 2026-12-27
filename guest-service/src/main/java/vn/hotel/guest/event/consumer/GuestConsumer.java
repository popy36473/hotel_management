package vn.hotel.guest.event.consumer;

import lombok.RequiredArgsConstructor;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import vn.hotel.guest.service.GuestService;
import vn.hotel.shared.Events;

@Component
@RequiredArgsConstructor
public class GuestConsumer {
  private final GuestService service;
  private final Events events;

  @KafkaListener(topics = {"user.registered"})
  public void receive(ConsumerRecord<String, String> message) {
    service.register(events.read(message.value()));
  }
}
