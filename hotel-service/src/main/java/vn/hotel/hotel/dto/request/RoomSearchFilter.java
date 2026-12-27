package vn.hotel.hotel.dto.request;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public abstract class RoomSearchFilter {
  @NotNull(message = "Thiếu số trang")
  @Min(value = 0, message = "Trang phải từ 0 trở lên")
  private Integer page = 0;

  @NotNull(message = "Thiếu kích thước trang")
  @Min(value = 1, message = "Mỗi trang phải có ít nhất 1 phần tử")
  @Max(value = 100, message = "Mỗi trang tối đa 100 phần tử")
  private Integer size = 10;

  private String sort = "id,desc";

  @PositiveOrZero(message = "Giá tối thiểu không được âm")
  private BigDecimal minPrice;

  @PositiveOrZero(message = "Giá tối đa không được âm")
  private BigDecimal maxPrice;

  @Positive(message = "Sức chứa phải lớn hơn 0")
  private Integer capacity;
}
