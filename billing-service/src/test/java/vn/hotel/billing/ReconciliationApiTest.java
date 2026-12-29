package vn.hotel.billing;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.ContextConfiguration;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import vn.hotel.billing.controller.ReconciliationController;
import vn.hotel.billing.payment.*;
import vn.hotel.billing.repository.*;
import vn.hotel.shared.Guard;
import vn.hotel.shared.exception.GlobalExceptionHandler;

@WebMvcTest
@ContextConfiguration(classes = {ReconciliationController.class, ReconciliationService.class,
    Guard.class, GlobalExceptionHandler.class})
class ReconciliationApiTest {
  @Autowired MockMvc mvc;
  @MockitoBean JwtDecoder jwt;
  @MockitoBean InvoiceRepository invoices;
  @MockitoBean DepositRepository deposits;
  @MockitoBean PaymentProvider provider;
  @MockitoBean FinalPaymentService payments;
  @MockitoBean JdbcTemplate db;

  private static final String PATH = "/api/invoices/reconciliation";
  private static final String ITEM = PATH + "/fcba1256-09dd-4474-98d6-4dd6cebfde98/DEPOSIT";
  private static final String BODY = """
      {"decision":"REFUND","method":"CASH","expectedAmount":"600000","proof":"C-001","note":"Signed"}
      """;

  private String bearer(String role) {
    when(jwt.decode(role)).thenReturn(Jwt.withTokenValue(role).subject("19").header("alg","none")
        .claim("role",role).build());
    return "Bearer " + role;
  }

  @Test
  void onlyAdminCanReadInspectOrRecord() throws Exception {
    mvc.perform(get(PATH)).andExpect(status().isUnauthorized());
    for (String role : List.of("CUSTOMER","RECEPTIONIST")) {
      String auth = bearer(role);
      mvc.perform(get(PATH).header("Authorization",auth)).andExpect(status().isForbidden());
      mvc.perform(get(ITEM + "/payos").header("Authorization",auth)).andExpect(status().isForbidden());
      mvc.perform(post(ITEM + "/resolve").header("Authorization",auth).header("Idempotency-Key","receipt-1")
          .contentType("application/json").content(BODY)).andExpect(status().isForbidden());
    }
    mvc.perform(post(ITEM + "/resolve").header("Authorization",bearer("ADMIN")).header("Idempotency-Key","receipt-1")
        .contentType("application/json").content(BODY.replace("600000","-1"))).andExpect(status().isBadRequest());
    verifyNoInteractions(db, invoices, deposits, provider, payments);
  }

  @Test
  @SuppressWarnings("unchecked")
  void adminReceivesEligibilityWithoutProviderLinkIdentifiers() throws Exception {
    var row = new ReconciliationService.Case("booking","DEPOSIT","DEPOSIT",123,"ref",600000,
        600000,null,"VND","private-link","private-link",5,null,null,null,null,null,null,0);
    doReturn(List.of(row)).when(db).query(contains("from reconciliation_cases c"),
        any(RowMapper.class), any(Object[].class));
    mvc.perform(get(PATH).header("Authorization",bearer("ADMIN"))).andExpect(status().isOk())
        .andExpect(jsonPath("$.success").value(true))
        .andExpect(jsonPath("$.data.cases[0].eligible").value(true))
        .andExpect(jsonPath("$.data.cases[0].link").doesNotHaveJsonPath())
        .andExpect(jsonPath("$.data.cases[0].observedLink").doesNotHaveJsonPath())
        .andExpect(jsonPath("$.data.history").isArray());
  }
}
