package vn.hotel.hotel.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Locale;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

@Entity
@Getter
@Setter
@Table(name = "room_types")
public class RoomType {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(nullable = false, unique = true, length = 100)
  private String name;

  @Column(nullable = false, precision = 16, scale = 0)
  private BigDecimal pricePerNight;

  @Column(nullable = false)
  private Integer capacity;

  @Column(length = 1000)
  private String description;

  @Column(length = 1000)
  private String amenities;

  @Column(nullable = false)
  private boolean deleted = false;

  @CreationTimestamp
  @Column(nullable = false, updatable = false)
  private LocalDateTime createdAt;

  @UpdateTimestamp
  @Column(nullable = false)
  private LocalDateTime updatedAt;

  private LocalDateTime deletedAt;

  public static String normalizeName(String name) {
    return name == null ? null : name.strip().toUpperCase(Locale.ROOT);
  }

  public void setName(String name) {
    this.name = normalizeName(name);
  }
}
