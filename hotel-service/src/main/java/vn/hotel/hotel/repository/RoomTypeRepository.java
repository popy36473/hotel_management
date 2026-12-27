package vn.hotel.hotel.repository;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.*;
import vn.hotel.hotel.entity.RoomType;

public interface RoomTypeRepository
    extends JpaRepository<RoomType, Long>, JpaSpecificationExecutor<RoomType> {
  boolean existsByName(String name);

  boolean existsByNameAndIdNot(String name, Long id);

  Optional<RoomType> findByIdAndDeletedFalse(Long id);

  // Giữ khóa đến khi phòng được lưu để tránh gán loại phòng vừa bị xóa.
  @Lock(LockModeType.PESSIMISTIC_READ)
  Optional<RoomType> findByNameAndDeletedFalse(String name);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  Optional<RoomType> findLockedByIdAndDeletedFalse(Long id);
}
