package vn.hotel.identity.config;

import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jose.jwk.source.ImmutableJWKSet;
import java.util.UUID;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;

@Configuration
public class JwtConfig {
  @Bean
  RSAKey signingKey() throws Exception {
    return new RSAKeyGenerator(2048).keyID(UUID.randomUUID().toString()).generate();
  }

  @Bean
  JwtEncoder encoder(RSAKey key) {
    return new org.springframework.security.oauth2.jwt.NimbusJwtEncoder(
        new ImmutableJWKSet<>(new JWKSet(key)));
  }

  @Bean
  PasswordEncoder passwords() {
    return new BCryptPasswordEncoder();
  }
}
