package vn.hotel.hotel.dto.request;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import vn.hotel.hotel.entity.RoomType;

public record RoomTypeCreateRequest(
    @NotBlank(message = "Tên loại phòng không được để trống")
        @Size(max = 100, message = "Tên loại phòng tối đa 100 ký tự")
        String name,
    @NotNull(message = "Vui lòng nhập sức chứa") @Positive(message = "Sức chứa phải lớn hơn 0")
        Integer capacity,
    @NotNull(message = "Vui lòng nhập giá phòng")
        @Positive(message = "Giá phòng phải lớn hơn 0")
        @Digits(
            integer = 16,
            fraction = 0,
            message = "Giá phòng phải là số nguyên VNĐ tối đa 16 chữ số")
        BigDecimal pricePerNight,
    @Size(max = 1000, message = "Tiện ích tối đa 1000 ký tự") String amenities,
    @Size(max = 1000, message = "Mô tả tối đa 1000 ký tự") String description) {
  public RoomTypeCreateRequest {
    name = RoomType.normalizeName(name);
  }
}
