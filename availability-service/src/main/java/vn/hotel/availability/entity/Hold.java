package vn.hotel.availability.entity;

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
@Table(name = "holds")
public class Hold {
  @Id
  @Column(name = "id")
  private String id;

  @Column(name = "room_id")
  private Long roomId;

  @Column(name = "expires")
  private OffsetDateTime expires;

  @Column(name = "confirmed")
  private boolean confirmed;
}
