package vn.hotel.availability.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatusCode;
import org.springframework.web.server.ResponseStatusException;

@Configuration
class InternalCalls {
  @Bean
  feign.RequestInterceptor internal(@Value("${hotel.internal-key:}") String key) {
    return request -> request.header("X-Internal", key);
  }

  @Bean
  feign.codec.ErrorDecoder feignErrors() {
    return (method, response) ->
        new ResponseStatusException(HttpStatusCode.valueOf(response.status()));
  }
}
