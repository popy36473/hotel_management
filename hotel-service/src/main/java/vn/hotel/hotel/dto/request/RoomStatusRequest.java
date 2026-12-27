package vn.hotel.hotel.dto.request;

import jakarta.validation.constraints.NotNull;
import vn.hotel.hotel.enums.RoomStatus;

public record RoomStatusRequest(
    @NotNull(message = "Vui lòng chọn trạng thái phòng") RoomStatus status,
    java.time.LocalDateTime expectedUpdatedAt) {
  public RoomStatusRequest(RoomStatus status) {
    this(status, null);
  }
}
