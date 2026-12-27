package vn.hotel.guest.repository;

import java.util.List;
import java.util.Set;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import vn.hotel.guest.entity.Guest;

public interface GuestRepository extends JpaRepository<Guest, Long> {
  interface GuestName {
    Long getId();
    String getFullName();
  }

  @Query("select g.id as id, g.fullName as fullName from Guest g where g.id in :ids and g.fullName is not null")
  List<GuestName> names(Set<Long> ids);

  boolean existsByIdAndFullNameIsNotNull(Long id);
}
