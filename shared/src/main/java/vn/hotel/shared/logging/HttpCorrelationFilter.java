package vn.hotel.shared.logging;

import static vn.hotel.shared.logging.Correlation.*;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.HandlerMapping;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public final class HttpCorrelationFilter extends OncePerRequestFilter {
  private static final Logger log = LoggerFactory.getLogger(HttpCorrelationFilter.class);

  @Override
  protected boolean shouldNotFilter(HttpServletRequest request) {
    String path = request.getRequestURI().substring(request.getContextPath().length());
    return !path.startsWith("/api/") && !path.startsWith("/internal/");
  }

  @Override
  protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
      throws ServletException, IOException {
    String id = resolve(req.getHeader(HEADER));
    String previous = MDC.get(KEY);
    long start = System.nanoTime();
    res.setHeader(HEADER, id);
    MDC.put(KEY, id);
    try {
      boolean completed = false;
      try {
        chain.doFilter(req, res);
        completed = true;
      } finally {
        // Only use the route template, never a URL containing a customer or booking ID.
        var route = req.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE);
        access(log, id, req.getMethod(), route, completed ? res.getStatus() : 500, start);
      }
    } finally {
      if (previous == null) MDC.remove(KEY);
      else MDC.put(KEY, previous);
    }
  }
}
