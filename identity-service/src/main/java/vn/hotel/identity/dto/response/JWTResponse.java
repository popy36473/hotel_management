package vn.hotel.identity.dto.response;

import java.util.List;
import lombok.*;

@Data
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class JWTResponse {
  private Long id;
  private String email;
  private List<String> roles;
  private String accessToken;
  private String refreshToken;
  @Builder.Default private String type = "Bearer";
}
