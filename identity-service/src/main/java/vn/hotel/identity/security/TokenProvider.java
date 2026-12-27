package vn.hotel.identity.security;

import java.time.Instant;
import java.util.HexFormat;
import lombok.RequiredArgsConstructor;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Component;
import vn.hotel.identity.entity.Account;

@Component
@RequiredArgsConstructor
public class TokenProvider {
  private final JwtEncoder encoder;

  public String access(Account account) {
    Instant now = Instant.now();
    var claims =
        JwtClaimsSet.builder()
            .issuer("hotel-identity")
            .subject(account.getId().toString())
            .issuedAt(now)
            .expiresAt(now.plusSeconds(900))
            .claim("role", account.getRole())
            .build();
    return encoder.encode(JwtEncoderParameters.from(claims)).getTokenValue();
  }

  public String digest(String text) {
    try {
      return HexFormat.of()
          .formatHex(
              java.security.MessageDigest.getInstance("SHA-256")
                  .digest(text.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
    } catch (java.security.NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
  }
}
