package vn.hotel.booking;

import static org.junit.jupiter.api.Assertions.*;
import static vn.hotel.shared.logging.Correlation.*;

import feign.RequestInterceptor;
import feign.RequestTemplate;
import java.io.IOException;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import vn.hotel.shared.logging.FeignCorrelation;
import vn.hotel.shared.logging.HttpCorrelationFilter;

class ForwardCorrelationTest {
  @Test
  void forwardsOnceEvenOnRetryAndRestoresContextAfterFailure() {
    try (var context = new AnnotationConfigApplicationContext(FeignCorrelation.class)) {
      var interceptor = context.getBean(RequestInterceptor.class);
      String id = UUID.randomUUID().toString();
      var req = new MockHttpServletRequest("GET", "/internal/bookings/123");
      req.addHeader(HEADER, id);
      MDC.put(KEY, "prior");
      try {
        assertThrows(IOException.class, () -> new HttpCorrelationFilter().doFilter(req,
            new MockHttpServletResponse(), (request, response) -> {
              var template = new RequestTemplate();
              template.header("X-Internal", "preserved");
              interceptor.apply(template);
              interceptor.apply(template);
              assertEquals(List.of(id), List.copyOf(template.headers().get(HEADER)));
              assertEquals("preserved", template.headers().get("X-Internal").iterator().next());
              throw new IOException("simulated");
            }));
        assertEquals("prior", MDC.get(KEY));
      } finally {
        MDC.remove(KEY);
      }
      var unrelated = new RequestTemplate();
      interceptor.apply(unrelated);
      assertFalse(unrelated.headers().containsKey(HEADER));
    }
  }
}
