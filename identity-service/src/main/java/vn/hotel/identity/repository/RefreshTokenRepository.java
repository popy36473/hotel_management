package vn.hotel.identity.repository;

import jakarta.persistence.LockModeType;
import java.time.OffsetDateTime;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import vn.hotel.identity.entity.RefreshToken;

public interface RefreshTokenRepository extends JpaRepository<RefreshToken, String> {
  @Query("select s.userId from RefreshToken s where s.digest = :digest")
  Optional<Long> findUserIdByDigest(String digest);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  Optional<RefreshToken> findByDigestAndExpiresAfter(String digest, OffsetDateTime now);

  void deleteByUserId(Long id);
}
