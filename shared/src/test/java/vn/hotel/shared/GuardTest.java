package vn.hotel.shared;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.InvalidBearerTokenException;

class GuardTest {
  @Test
  void subjectMustBeAPositiveAccountId() {
    var builder = Jwt.withTokenValue("test").header("alg", "none");
    assertEquals(42L, Guard.userId(builder.subject("42").build()));
    for (String value : new String[] {"0", "-1", "unknown", "9223372036854775808"}) {
      assertThrows(
          InvalidBearerTokenException.class, () -> Guard.userId(builder.subject(value).build()));
    }
  }
}
