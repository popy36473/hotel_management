package vn.hotel.hotel.specification;

import jakarta.persistence.criteria.Predicate;
import java.util.ArrayList;
import java.util.List;
import org.springframework.data.jpa.domain.Specification;
import vn.hotel.hotel.dto.request.RoomFilterRequest;
import vn.hotel.hotel.entity.Room;
import vn.hotel.hotel.entity.RoomType;
import vn.hotel.hotel.enums.RoomStatus;

public final class RoomSpecification {
  private RoomSpecification() {}

  public static Specification<Room> matching(RoomFilterRequest f, boolean staff) {
    return (root, query, cb) -> {
      List<Predicate> conditions = new ArrayList<>();
      conditions.add(cb.isFalse(root.get("deleted")));
      if (!staff) conditions.add(cb.equal(root.get("status"), RoomStatus.ACTIVE));
      if (f.getStatus() != null) conditions.add(cb.equal(root.get("status"), f.getStatus()));
      if (f.getRoomNumber() != null && !f.getRoomNumber().isBlank())
        conditions.add(cb.gt(cb.locate(root.get("roomNumber"), f.getRoomNumber().strip()), 0));
      if (f.getFloor() != null) conditions.add(cb.equal(root.get("floor"), f.getFloor()));
      // Dùng chung đường dẫn quan hệ với EntityGraph để Hibernate chỉ JOIN một lần.
      var type = root.<RoomType>get("roomType");
      if (f.getRoomType() != null && !f.getRoomType().isBlank())
        conditions.add(cb.equal(type.get("name"), RoomType.normalizeName(f.getRoomType())));
      RoomTypeSpecification.addConditions(type, f, cb, conditions);
      return cb.and(conditions.toArray(Predicate[]::new));
    };
  }
}
