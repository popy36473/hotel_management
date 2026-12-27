package vn.hotel.gateway;

import static org.springframework.http.HttpStatus.*;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.util.concurrent.TimeoutException;
import org.springframework.boot.web.reactive.error.ErrorWebExceptionHandler;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;
import vn.hotel.shared.dto.response.ApiResponse;

@Component
@Order(-2)
class GatewayErrors implements ErrorWebExceptionHandler {
  private final ObjectMapper json;

  GatewayErrors(ObjectMapper json) {
    this.json = json;
  }

  @Override
  public Mono<Void> handle(ServerWebExchange exchange, Throwable error) {
    if (exchange.getResponse().isCommitted()) return Mono.error(error);
    HttpStatus status = INTERNAL_SERVER_ERROR;
    if (error instanceof ResponseStatusException ex) {
      status = HttpStatus.resolve(ex.getStatusCode().value());
    } else if (error instanceof IOException || error instanceof TimeoutException) {
      status = SERVICE_UNAVAILABLE;
    }
    return write(exchange, status == null ? INTERNAL_SERVER_ERROR : status);
  }

  Mono<Void> write(ServerWebExchange exchange, HttpStatus status) {
    var response = exchange.getResponse();
    response.setStatusCode(status);
    response.getHeaders().setContentType(MediaType.APPLICATION_JSON);
    try {
      byte[] body = json.writeValueAsBytes(ApiResponse.failure(status).getBody());
      return response.writeWith(Mono.just(response.bufferFactory().wrap(body)));
    } catch (JsonProcessingException ex) {
      return Mono.error(ex);
    }
  }
}
