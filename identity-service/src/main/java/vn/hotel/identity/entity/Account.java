package vn.hotel.identity.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(name = "accounts")
public class Account {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  @Column(name = "id")
  private Long id;

  @Column(name = "email")
  private String email;

  @Column(name = "hash")
  private String hash;

  @Column(name = "role")
  private String role;

  @Column(nullable = false)
  private boolean deleted = false;

  @Column(name = "deleted_at")
  private LocalDateTime deletedAt;

  public Account(Long id, String email, String hash, String role) {
    this.id = id;
    this.email = email;
    this.hash = hash;
    this.role = role;
  }

  public void softDelete() {
    deleted = true;
    deletedAt = LocalDateTime.now();
  }
}
