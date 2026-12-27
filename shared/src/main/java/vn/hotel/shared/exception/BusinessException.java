package vn.hotel.shared.exception;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

public class BusinessException extends ResponseStatusException {
  public BusinessException(String message) {
    this(HttpStatus.CONFLICT, message);
  }

  public BusinessException(HttpStatus status, String message) {
    super(status, message);
  }
}
