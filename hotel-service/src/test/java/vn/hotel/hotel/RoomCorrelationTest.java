package vn.hotel.hotel;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static vn.hotel.shared.logging.Correlation.HEADER;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

@ExtendWith(OutputCaptureExtension.class)
class RoomCorrelationTest extends RoomApiSupport {
  @Test
  void tracesValidationFailureAndRecoveryWithoutQueryData(CapturedOutput output) throws Exception {
    String id = UUID.randomUUID().toString();
    mvc.perform(get(BASE).header(HEADER, id).param("size", "0").param("roomNumber", "never-log-this"))
        .andExpect(status().isBadRequest()).andExpect(header().string(HEADER, id));
    assertTrue(output.getAll().contains("correlationId=" + id + " method=GET route=/api/rooms status=400"));
    assertFalse(output.getAll().contains("never-log-this"));
    var response = mvc.perform(get(BASE).param("size", "1").header(HEADER, "bad input"))
        .andExpect(status().isOk()).andReturn().getResponse();
    var next = UUID.fromString(response.getHeader(HEADER));
    assertNotEquals(id, next.toString());
    assertTrue(output.getAll().contains("correlationId=" + next + " method=GET route=/api/rooms status=200"));
    mvc.perform(get("/actuator/health")).andExpect(header().doesNotExist(HEADER));
  }
}
