package vn.hotel.hotel.messaging;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.util.concurrent.CompletableFuture;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.kafka.core.KafkaTemplate;
import vn.hotel.shared.RoomUsage;
import vn.hotel.shared.exception.BusinessException;

class RoomUsageCheckTest {
  @SuppressWarnings("unchecked")
  private final KafkaTemplate<String, String> kafka = mock(KafkaTemplate.class);

  private final RoomUsageCheck usage = new RoomUsageCheck(kafka);

  private void replies(String booking, String hold) {
    when(kafka.send(eq(RoomUsage.QUERY), anyString(), eq("7")))
        .thenAnswer(
            call -> {
              String key = call.getArgument(1);
              usage.receive(
                  new ConsumerRecord<>(RoomUsage.BOOKINGS, 0, 0, "unrelated", RoomUsage.BUSY));
              usage.receive(new ConsumerRecord<>(RoomUsage.HOLDS, 0, 0, key, hold));
              usage.receive(new ConsumerRecord<>(RoomUsage.BOOKINGS, 0, 0, key, booking));
              return CompletableFuture.completedFuture(null);
            });
  }

  @Test
  void statusOnlyNeedsTheMatchingBookingResponse() {
    when(kafka.send(eq(RoomUsage.QUERY), startsWith(RoomUsage.OCCUPANCY), eq("7")))
        .thenAnswer(call -> {
          String key = call.getArgument(1);
          usage.receive(new ConsumerRecord<>(RoomUsage.HOLDS, 0, 0, key, RoomUsage.BUSY));
          usage.receive(new ConsumerRecord<>(RoomUsage.BOOKINGS, 0, 0, key, RoomUsage.FREE));
          return CompletableFuture.completedFuture(null);
        });
    assertDoesNotThrow(() -> usage.requireVacant(7L));
    replies(RoomUsage.BUSY, RoomUsage.FREE);
    assertEquals(409, assertThrows(BusinessException.class,
        () -> usage.requireVacant(7L)).getStatusCode().value());
  }

  @Test
  void needsTwoCorrelatedReplies() {
    replies(RoomUsage.FREE, RoomUsage.FREE);
    assertDoesNotThrow(() -> usage.requireUnused(7L));
  }

  @ParameterizedTest
  @CsvSource({"BUSY,FREE", "FREE,BUSY", "BUSY,BUSY"})
  void cannotDeleteBusyRoom(String booking, String hold) {
    replies(booking, hold);
    assertEquals(
        409,
        assertThrows(BusinessException.class, () -> usage.requireUnused(7L))
            .getStatusCode()
            .value());
  }

  @Test
  void unreachableBrokerFailsClosed() {
    when(kafka.send(eq(RoomUsage.QUERY), anyString(), eq("7")))
        .thenThrow(new org.springframework.kafka.KafkaException("offline"));
    assertEquals(503, assertThrows(BusinessException.class,
        () -> usage.requireVacant(7L)).getStatusCode().value());
    assertEquals(
        503,
        assertThrows(BusinessException.class, () -> usage.requireUnused(7L))
            .getStatusCode()
            .value());
  }

  @Test
  void missingBookingReplyFailsClosed() {
    replies("INVALID", RoomUsage.FREE);
    assertEquals(
        503,
        assertThrows(BusinessException.class, () -> usage.requireUnused(7L))
            .getStatusCode()
            .value());
  }
}
