package vn.hotel.shared.exception;

import feign.RetryableException;
import org.springframework.boot.autoconfigure.condition.ConditionalOnClass;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import vn.hotel.shared.dto.response.ApiResponse;

@Order(0)
@RestControllerAdvice
@ConditionalOnClass(name = "feign.RetryableException")
public class FeignExceptionHandler {
  @ExceptionHandler(RetryableException.class)
  ResponseEntity<ApiResponse<Void>> unavailable() {
    return ApiResponse.failure(HttpStatus.SERVICE_UNAVAILABLE);
  }
}
