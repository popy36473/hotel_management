package vn.hotel.identity.repository;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import vn.hotel.identity.entity.Account;

public interface AccountRepository
    extends JpaRepository<Account, Long>, JpaSpecificationExecutor<Account> {
  boolean existsByEmail(String email);

  boolean existsByEmailIgnoreCase(String email);

  boolean existsByRole(String role);

  Optional<Account> findByEmail(String email);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  Optional<Account> findLockedByEmailAndDeletedFalse(String email);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  Optional<Account> findLockedById(Long id);
}
