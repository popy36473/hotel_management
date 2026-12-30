package vn.hotel.gateway;

import static org.springframework.cloud.gateway.support.ServerWebExchangeUtils.GATEWAY_ROUTE_ATTR;
import static vn.hotel.shared.logging.Correlation.HEADER;

import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.cloud.gateway.route.Route;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.server.WebFilter;
import org.springframework.web.server.WebFilterChain;
import reactor.core.publisher.Mono;
import vn.hotel.shared.logging.Correlation;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
final class CorrelationFilter implements WebFilter {
  private static final Logger log = LoggerFactory.getLogger(CorrelationFilter.class);

  @Override
  public Mono<Void> filter(ServerWebExchange exchange, WebFilterChain chain) {
    var request = exchange.getRequest();
    if (!request.getPath().pathWithinApplication().value().startsWith("/api/")) {
      return chain.filter(exchange);
    }
    // Issue one ID at the public boundary, including for requests rejected by security.
    String id = UUID.randomUUID().toString();
    long start = System.nanoTime();
    var forwarded = request.mutate().headers(headers -> headers.set(HEADER, id)).build();
    var response = exchange.getResponse();
    // WebFlux may switch threads. Keep the ID in this request's closure, not a thread-local.
    response.beforeCommit(() -> {
      response.getHeaders().set(HEADER, id);
      Route route = exchange.getAttribute(GATEWAY_ROUTE_ATTR);
      var status = response.getStatusCode();
      Correlation.access(log, id, request.getMethod().name(), route == null ? null : route.getId(),
          status == null ? 200 : status.value(), start);
      return Mono.empty();
    });
    return chain.filter(exchange.mutate().request(forwarded).build());
  }
}
