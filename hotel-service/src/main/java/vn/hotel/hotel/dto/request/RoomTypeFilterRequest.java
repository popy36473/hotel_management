package vn.hotel.hotel.dto.request;

import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class RoomTypeFilterRequest extends RoomSearchFilter {
  @Size(max = 100, message = "Tên loại phòng tối đa 100 ký tự")
  private String name;
}
