package vn.hotel.billing;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.ContextConfiguration;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import vn.hotel.billing.controller.BillingController;
import vn.hotel.billing.dto.request.ChargeRequest;
import vn.hotel.billing.service.BillingService;
import vn.hotel.shared.Guard;
import vn.hotel.shared.exception.GlobalExceptionHandler;

@WebMvcTest
@ContextConfiguration(classes = {BillingController.class, Guard.class, GlobalExceptionHandler.class})
class ChargeApiTest {
  private static final String ITEMS = "/api/invoices/booking/stay/items";
  @Autowired MockMvc mvc;
  @MockitoBean JwtDecoder decoder;
  @MockitoBean BillingService billing;

  private Jwt desk() {
    var jwt = Jwt.withTokenValue("test").subject("19").header("alg", "none")
        .claim("role", "RECEPTIONIST").build();
    when(decoder.decode("test")).thenReturn(jwt);
    return jwt;
  }

  @Test
  void legacyAddDefaultsToOneAndOnlyTheHeaderSuppliesTheKey() throws Exception {
    var user = desk();
    mvc.perform(post(ITEMS).header("Authorization", "Bearer test").header("Idempotency-Key", "first-add")
        .contentType("application/json").content("""
          {"label":"Water","amount":10000,"key":"ignored"}
          """)).andExpect(status().isCreated());
    verify(billing).charge(user, "stay", new ChargeRequest("Water", 10000, 1, "first-add"));
    mvc.perform(put(ITEMS + "/line").header("Authorization", "Bearer test")
        .header("Idempotency-Key", "quantity-one").contentType("application/json")
        .content("""
          {"expectedQuantity":1,"quantity":0}
          """)).andExpect(status().isOk());
    verify(billing).changeQuantity(user, "stay", "line", 1, 0, "quantity-one");
  }

  @Test
  void rejectsMissingQuantitiesFractionsAndMissingKeys() throws Exception {
    desk();
    mvc.perform(put(ITEMS + "/line")).andExpect(status().isUnauthorized());
    for (String n : new String[]{"-1", "null", "0.5", "1000"}) {
      mvc.perform(put(ITEMS + "/line").header("Authorization", "Bearer test")
          .header("Idempotency-Key", "bad-count").contentType("application/json")
          .content("{\"expectedQuantity\":2,\"quantity\":" + n + "}")).andExpect(status().isBadRequest());
    }
    mvc.perform(post(ITEMS).header("Authorization", "Bearer test").header("Idempotency-Key", "fractional")
        .contentType("application/json").content("""
          {"label":"Water","amount":10000,"quantity":1.5}
          """)).andExpect(status().isBadRequest());
    mvc.perform(put(ITEMS + "/line").header("Authorization", "Bearer test")
        .contentType("application/json").content("""
          {"expectedQuantity":1,"quantity":2}
          """)).andExpect(status().isBadRequest());
    verifyNoInteractions(billing);
  }
}
