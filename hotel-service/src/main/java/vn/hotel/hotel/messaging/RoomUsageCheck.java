package vn.hotel.hotel.messaging;

import static org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE;

import java.util.UUID;
import java.util.concurrent.*;
import lombok.RequiredArgsConstructor;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;
import vn.hotel.shared.RoomUsage;
import vn.hotel.shared.exception.BusinessException;

@Component
@RequiredArgsConstructor
public class RoomUsageCheck {
  private final KafkaTemplate<String, String> kafka;
  private final ConcurrentMap<String, Replies> pending = new ConcurrentHashMap<>();

  private static class Replies {
    final CompletableFuture<Boolean> bookings = new CompletableFuture<>();
    final CompletableFuture<Boolean> holds = new CompletableFuture<>();
  }

  public void requireUnused(Long roomId) {
    Replies replies = ask(roomId, false);
    if (replies.bookings.join())
      throw new BusinessException("Phòng có đơn đặt còn hiệu lực hoặc khách đang lưu trú");
    if (replies.holds.join()) throw new BusinessException("Phòng đang được giữ");
  }

  public void requireVacant(Long roomId) {
    if (ask(roomId, true).bookings.join())
      throw new BusinessException("Phòng đang có khách hoặc đang xử lý nhận, trả phòng");
  }

  private Replies ask(Long roomId, boolean occupancyOnly) {
    String key = (occupancyOnly ? RoomUsage.OCCUPANCY : "") + UUID.randomUUID();
    Replies replies = new Replies();
    pending.put(key, replies);
    try {
      var sent = kafka.send(RoomUsage.QUERY, key, roomId.toString());
      var required = occupancyOnly
          ? CompletableFuture.allOf(sent, replies.bookings)
          : CompletableFuture.allOf(sent, replies.bookings, replies.holds);
      required.get(5, TimeUnit.SECONDS);
      return replies;
    } catch (InterruptedException ex) {
      Thread.currentThread().interrupt();
      throw unavailable();
    } catch (TimeoutException | ExecutionException | RuntimeException ex) {
      throw unavailable();
    } finally {
      pending.remove(key);
    }
  }

  private BusinessException unavailable() {
    return new BusinessException(
        SERVICE_UNAVAILABLE, "Không thể xác minh đơn đặt và lượt giữ phòng");
  }

  // Mỗi instance nhận tất cả phản hồi, chỉ xử lý UUID do chính nó tạo.
  @KafkaListener(
      topics = {RoomUsage.BOOKINGS, RoomUsage.HOLDS},
      groupId = "room-check-${random.uuid}",
      properties = "auto.offset.reset=latest")
  public void receive(ConsumerRecord<String, String> reply) {
    if (reply.key() == null) return;
    Replies replies = pending.get(reply.key());
    if (replies == null) return;
    if (!RoomUsage.FREE.equals(reply.value()) && !RoomUsage.BUSY.equals(reply.value())) return;
    boolean busy = RoomUsage.BUSY.equals(reply.value());
    if (RoomUsage.BOOKINGS.equals(reply.topic())) replies.bookings.complete(busy);
    if (RoomUsage.HOLDS.equals(reply.topic())) replies.holds.complete(busy);
  }
}
