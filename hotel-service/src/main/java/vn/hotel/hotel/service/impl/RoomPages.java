package vn.hotel.hotel.service.impl;

import java.util.Map;
import org.springframework.data.domain.*;
import org.springframework.http.HttpStatus;
import vn.hotel.hotel.dto.request.RoomSearchFilter;
import vn.hotel.shared.dto.response.PageResponse;
import vn.hotel.shared.exception.BusinessException;

final class RoomPages {
  private RoomPages() {}

  static Pageable pageable(RoomSearchFilter filter, Map<String, String> fields) {
    if (filter.getMinPrice() != null
        && filter.getMaxPrice() != null
        && filter.getMinPrice().compareTo(filter.getMaxPrice()) > 0)
      throw new BusinessException(
          HttpStatus.BAD_REQUEST, "Giá tối thiểu không được lớn hơn giá tối đa");
    if ((long) filter.getPage() * filter.getSize() > Integer.MAX_VALUE)
      throw new BusinessException(HttpStatus.BAD_REQUEST, "Số trang quá lớn");
    String[] parts = filter.getSort().split(",", -1);
    if (parts.length != 2
        || !fields.containsKey(parts[0])
        || Sort.Direction.fromOptionalString(parts[1]).isEmpty())
      throw new BusinessException(HttpStatus.BAD_REQUEST, "Trường hoặc hướng sắp xếp không hợp lệ");
    Sort sort = Sort.by(Sort.Direction.fromString(parts[1]), fields.get(parts[0]));
    if (!parts[0].equals("id")) sort = sort.and(Sort.by("id").descending());
    return PageRequest.of(filter.getPage(), filter.getSize(), sort);
  }

  static <T> PageResponse<T> response(Page<T> result) {
    return new PageResponse<>(
        result.getContent(),
        result.getNumber(),
        result.getSize(),
        result.getTotalElements(),
        result.getTotalPages(),
        result.isLast());
  }
}
