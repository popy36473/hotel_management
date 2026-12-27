package vn.hotel.hotel.specification;

import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.Path;
import jakarta.persistence.criteria.Predicate;
import java.util.ArrayList;
import java.util.List;
import org.springframework.data.jpa.domain.Specification;
import vn.hotel.hotel.dto.request.RoomSearchFilter;
import vn.hotel.hotel.dto.request.RoomTypeFilterRequest;
import vn.hotel.hotel.entity.RoomType;

public final class RoomTypeSpecification {
  private RoomTypeSpecification() {}

  public static Specification<RoomType> matching(RoomTypeFilterRequest filter) {
    return (root, query, cb) -> {
      List<Predicate> conditions = new ArrayList<>();
      addConditions(root, filter, cb, conditions);
      if (filter.getName() != null && !filter.getName().isBlank()) {
        String name = RoomType.normalizeName(filter.getName());
        conditions.add(cb.gt(cb.locate(root.get("name"), name), 0));
      }
      return cb.and(conditions.toArray(Predicate[]::new));
    };
  }

  static void addConditions(
      Path<RoomType> type, RoomSearchFilter f, CriteriaBuilder cb, List<Predicate> conditions) {
    conditions.add(cb.isFalse(type.get("deleted")));
    if (f.getCapacity() != null) conditions.add(cb.ge(type.get("capacity"), f.getCapacity()));
    if (f.getMinPrice() != null)
      conditions.add(cb.ge(type.get("pricePerNight"), f.getMinPrice()));
    if (f.getMaxPrice() != null)
      conditions.add(cb.le(type.get("pricePerNight"), f.getMaxPrice()));
  }
}
