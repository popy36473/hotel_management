package vn.hotel.identity;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import vn.hotel.identity.dto.request.ChangePasswordRequest;

class ChangePasswordRequestTest {
  private static final ValidatorFactory factory = Validation.buildDefaultValidatorFactory();
  private static final Validator validator = factory.getValidator();

  @AfterAll
  static void closeFactory() {
    factory.close();
  }

  @ParameterizedTest
  @NullAndEmptySource
  @ValueSource(strings = {"        "})
  void currentPasswordMustNotBeBlank(String value) {
    assertFalse(validator.validate(new ChangePasswordRequest(value, "new-pass")).isEmpty());
  }

  @ParameterizedTest
  @NullAndEmptySource
  @ValueSource(strings = {"        ", "1234567"})
  void newPasswordMustNotBeBlankOrTooShort(String value) {
    assertFalse(validator.validate(new ChangePasswordRequest("old-pass", value)).isEmpty());
  }

  @Test
  void acceptsEightCharacters() {
    assertTrue(validator.validate(new ChangePasswordRequest("old-pass", "new-pass")).isEmpty());
  }
}
