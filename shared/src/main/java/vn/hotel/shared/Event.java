package vn.hotel.shared;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.UUID;

public record Event(
    String eventId, String id, Long owner, int revision, long amount, boolean fail, Long holdUntil,
    @JsonInclude(JsonInclude.Include.NON_NULL) Long checkedOutAt) {
  public Event(String eventId, String id, Long owner, int revision, long amount, boolean fail, Long holdUntil) {
    this(eventId, id, owner, revision, amount, fail, holdUntil, null);
  }

  public static Event of(String id, Long owner, int revision, long amount, boolean fail) {
    return new Event(UUID.randomUUID().toString(), id, owner, revision, amount, fail, null);
  }

  public Event withHoldUntil(long epochSecond) {
    return new Event(eventId, id, owner, revision, amount, fail, epochSecond, checkedOutAt);
  }

  public Event withCheckout(long epochSecond) {
    return new Event(eventId, id, owner, revision, amount, fail, holdUntil, epochSecond);
  }

  public Event next() {
    return new Event(UUID.randomUUID().toString(), id, owner, revision, amount, fail, holdUntil, checkedOutAt);
  }
}
