package vn.hotel.identity.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "sessions")
public class RefreshToken {
  @Id
  @Column(name = "digest")
  private String digest;

  @Column(name = "user_id")
  private Long userId;

  @Column(name = "expires")
  private OffsetDateTime expires;
}
