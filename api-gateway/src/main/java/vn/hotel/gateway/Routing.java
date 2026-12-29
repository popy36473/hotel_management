package vn.hotel.gateway;

import static org.springframework.http.HttpStatus.*;
import static org.springframework.security.config.Customizer.withDefaults;

import org.springframework.cloud.gateway.route.*;
import org.springframework.cloud.gateway.route.builder.RouteLocatorBuilder;
import org.springframework.context.annotation.*;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.config.web.server.ServerHttpSecurity;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.web.server.SecurityWebFilterChain;

@Configuration
class Routing {
  @Bean
  RouteLocator routes(RouteLocatorBuilder builder) {
    return builder
        .routes()
        .route(
            "identity", r -> r.path("/api/auth/**", "/api/users/**").uri("lb://identity-service"))
        .route("hotel", r -> r.path("/api/rooms/**", "/api/room-types/**").uri("lb://hotel-service"))
        .route("guest", r -> r.path("/api/guests/**").uri("lb://guest-service"))
        .route("availability", r -> r.path("/api/availability/**").uri("lb://availability-service"))
        .route("booking", r -> r.path("/api/bookings/**").uri("lb://booking-service"))
        .route(
            "billing",
            r -> r.path("/api/invoices/**", "/api/payments/**").uri("lb://billing-service"))
        .route(
            "notification", r -> r.path("/api/notifications/**").uri("lb://notification-service"))
        .build();
  }

  @Bean
  SecurityWebFilterChain security(ServerHttpSecurity h, GatewayErrors errors) {
    return h.csrf(x -> x.disable())
        .authorizeExchange(
            x ->
                x.pathMatchers(
                        "/actuator/health",
                        "/api/auth/login",
                        "/api/auth/register",
                        "/api/auth/refresh")
                    .permitAll()
                    .pathMatchers(org.springframework.http.HttpMethod.GET, "/actuator/prometheus")
                    .permitAll()
                    .pathMatchers(org.springframework.http.HttpMethod.POST, "/api/payments/payos/webhook")
                    .permitAll()
                    .pathMatchers("/api/bookings/analytics/**", "/api/invoices/analytics/**",
                        "/api/rooms/analytics/**")
                    .access((authentication, context) -> authentication
                        .map(auth -> new AuthorizationDecision(auth instanceof JwtAuthenticationToken token
                            && token.isAuthenticated()
                            && "ADMIN".equals(token.getToken().getClaimAsString("role"))))
                        .defaultIfEmpty(new AuthorizationDecision(false)))
                    .pathMatchers(
                        org.springframework.http.HttpMethod.GET,
                        "/api/rooms",
                        "/api/rooms/{id}",
                        "/api/room-types",
                        "/api/room-types/{id}")
                    .permitAll()
                    .anyExchange()
                    .authenticated())
        .exceptionHandling(
            x ->
                x.authenticationEntryPoint((exchange, ex) -> errors.write(exchange, UNAUTHORIZED))
                    .accessDeniedHandler((exchange, ex) -> errors.write(exchange, FORBIDDEN)))
        .oauth2ResourceServer(
            x ->
                x.jwt(withDefaults())
                    .authenticationEntryPoint(
                        (exchange, ex) -> errors.write(exchange, UNAUTHORIZED))
                    .accessDeniedHandler((exchange, ex) -> errors.write(exchange, FORBIDDEN)))
        .build();
  }
}
