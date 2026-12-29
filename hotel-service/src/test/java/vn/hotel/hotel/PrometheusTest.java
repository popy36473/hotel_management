package vn.hotel.hotel;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.autoconfigure.actuate.observability.AutoConfigureObservability;
import org.springframework.test.context.TestPropertySource;

@AutoConfigureObservability
@TestPropertySource(properties = "management.endpoints.web.exposure.include=health,prometheus")
class PrometheusTest extends RoomApiSupport {
  @Test
  void scrapeIncludesJvmAndRequestsAndOtherPathsStayProtected() throws Exception {
    mvc.perform(get("/api/rooms")).andExpect(status().isOk());
    mvc.perform(get("/actuator/prometheus"))
        .andExpect(status().isOk())
        .andExpect(content().string(containsString("jvm_memory_used_bytes{")))
        .andExpect(content().string(containsString("http_server_requests_seconds_count{")));
    mvc.perform(get("/actuator/env")).andExpect(status().isUnauthorized());
    mvc.perform(post("/actuator/prometheus")).andExpect(status().isUnauthorized());
  }
}
