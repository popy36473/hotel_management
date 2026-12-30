package vn.hotel.shared.logging;

import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.event.Level;

/** HTTP access logs shared by WebFlux and MVC. Never record headers, body or query values. */
public final class Correlation {
  public static final String HEADER = "X-Correlation-ID";
  public static final String KEY = "correlationId";
  private static final Pattern UUID_FORMAT =
      Pattern.compile("[a-fA-F0-9]{8}-(?:[a-fA-F0-9]{4}-){3}[a-fA-F0-9]{12}");

  private Correlation() {}

  public static String resolve(String value) {
    return value != null && UUID_FORMAT.matcher(value).matches()
        ? value : UUID.randomUUID().toString();
  }

  public static void access(Logger log, String id, String method, Object route, int status, long start) {
    Level severity = status >= 500 ? Level.ERROR : status >= 400 ? Level.WARN : Level.INFO;
    log.atLevel(severity).log("correlationId={} method={} route={} status={} durationMs={}",
        id, method, route == null ? "unmatched" : route, status,
        TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - start));
  }
}
