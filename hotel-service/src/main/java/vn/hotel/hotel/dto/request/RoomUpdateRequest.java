package vn.hotel.hotel.dto.request;

import jakarta.validation.constraints.*;
import vn.hotel.hotel.entity.RoomType;

public record RoomUpdateRequest(
    @NotBlank(message = "Số phòng không được để trống")
        @Size(max = 20, message = "Số phòng tối đa 20 ký tự")
        String roomNumber,
    @NotNull(message = "Vui lòng nhập tầng") @Min(value = 1, message = "Tầng phải từ 1 trở lên")
        Integer floor,
    @NotBlank(message = "Vui lòng chọn loại phòng")
        @Size(max = 100, message = "Tên loại phòng tối đa 100 ký tự")
        String roomType,
    @Size(max = 1000, message = "Mô tả tối đa 1000 ký tự") String description) {
  public RoomUpdateRequest {
    if (roomNumber != null) roomNumber = roomNumber.strip();
    roomType = RoomType.normalizeName(roomType);
  }
}
