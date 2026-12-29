package vn.hotel.shared;

import static org.springframework.http.HttpStatus.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.DispatcherType;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.InvalidBearerTokenException;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.web.server.ResponseStatusException;
import vn.hotel.shared.dto.response.ApiResponse;
import vn.hotel.shared.exception.BusinessException;

@Configuration
public class Guard {
  @Bean
  SecurityFilterChain chain(
      HttpSecurity http, ObjectMapper json, @Value("${hotel.internal-key:}") String key)
      throws Exception {
    var converter = new JwtAuthenticationConverter();
    AuthenticationEntryPoint entry = (req, res, ex) -> write(json, res, UNAUTHORIZED);
    AccessDeniedHandler denied = (req, res, ex) -> write(json, res, FORBIDDEN);
    return http.csrf(c -> c.disable())
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(
            r ->
                r.dispatcherTypeMatchers(DispatcherType.ERROR)
                    .permitAll()
                    .requestMatchers(org.springframework.http.HttpMethod.GET, "/actuator/prometheus")
                    .permitAll()
                    .requestMatchers(org.springframework.http.HttpMethod.POST, "/api/payments/payos/webhook")
                    .permitAll()
                    .requestMatchers(
                        "/keys",
                        "/actuator/health",
                        "/api/auth/login",
                        "/api/auth/register",
                        "/api/auth/refresh")
                    .permitAll()
                    .requestMatchers(
                        org.springframework.http.HttpMethod.GET,
                        "/api/rooms",
                        "/api/rooms/{id}",
                        "/api/room-types",
                        "/api/room-types/{id}")
                    .permitAll()
                    .requestMatchers("/internal/**")
                    .access(
                        (auth, ctx) ->
                            new AuthorizationDecision(
                                !key.isBlank()
                                    && key.equals(ctx.getRequest().getHeader("X-Internal"))))
                    .anyRequest()
                    .authenticated())
        .exceptionHandling(e -> e.authenticationEntryPoint(entry).accessDeniedHandler(denied))
        .oauth2ResourceServer(
            s ->
                s.authenticationEntryPoint(entry)
                    .accessDeniedHandler(denied)
                    .jwt(
                        j ->
                            j.jwtAuthenticationConverter(
                                jwt -> {
                                  userId(jwt);
                                  return converter.convert(jwt);
                                })))
        .build();
  }

  private static void write(ObjectMapper json, HttpServletResponse response, HttpStatus status)
      throws IOException {
    response.setStatus(status.value());
    response.setContentType("application/json");
    json.writeValue(response.getOutputStream(), ApiResponse.failure(status).getBody());
  }

  public static Long userId(Jwt jwt) {
    try {
      String subject = jwt.getSubject();
      long id = Long.parseLong(subject);
      if (id > 0 && Long.toString(id).equals(subject)) return id;
    } catch (NumberFormatException ignored) {
      // Legacy UUID subjects must authenticate again.
    }
    throw new InvalidBearerTokenException("Mã tài khoản không hợp lệ");
  }

  public static boolean staff(Jwt jwt) {
    return "ADMIN".equals(jwt.getClaimAsString("role"))
        || "RECEPTIONIST".equals(jwt.getClaimAsString("role"));
  }

  public static void requireAdmin(Jwt jwt) {
    require(jwt != null && "ADMIN".equals(jwt.getClaimAsString("role")));
  }

  public static void require(boolean ok) {
    if (!ok) throw new ResponseStatusException(FORBIDDEN);
  }

  public static void check(boolean ok) {
    if (!ok) throw new BusinessException("Xung đột nghiệp vụ");
  }
}
