package vn.hotel.hotel.dto.request;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;
import vn.hotel.hotel.enums.RoomStatus;

@Getter
@Setter
public class RoomFilterRequest extends RoomSearchFilter {
  private String roomNumber;

  @Min(value = 1, message = "Tầng phải từ 1 trở lên")
  private Integer floor;

  @Size(max = 100, message = "Tên loại phòng tối đa 100 ký tự")
  private String roomType;

  private RoomStatus status;
}
