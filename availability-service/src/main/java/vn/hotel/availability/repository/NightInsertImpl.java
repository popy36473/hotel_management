package vn.hotel.availability.repository;

import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;
import vn.hotel.availability.entity.Night;

@Repository
@RequiredArgsConstructor
public class NightInsertImpl implements NightInsert {
  private final EntityManager entityManager;

  @Override
  public void insert(Night night) {
    entityManager.persist(night);
    entityManager.flush();
  }
}
