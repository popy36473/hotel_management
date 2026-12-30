package vn.hotel.shared.logging;

import feign.RequestInterceptor;
import org.slf4j.MDC;
import org.springframework.boot.autoconfigure.condition.ConditionalOnClass;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
@ConditionalOnClass(name = "feign.RequestInterceptor")
public class FeignCorrelation {
  @Bean
  RequestInterceptor forwardCorrelationId() {
    return request -> {
      String id = MDC.get(Correlation.KEY);
      if (id != null) {
        request.removeHeader(Correlation.HEADER);
        request.header(Correlation.HEADER, id);
      }
    };
  }
}
