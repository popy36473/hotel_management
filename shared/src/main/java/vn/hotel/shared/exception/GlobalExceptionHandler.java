package vn.hotel.shared.exception;

import static org.springframework.http.HttpStatus.*;

import jakarta.validation.ConstraintViolationException;
import java.util.*;
import org.springframework.dao.*;
import org.springframework.http.*;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.server.ResponseStatusException;
import vn.hotel.shared.dto.response.ApiResponse;

@RestControllerAdvice
public class GlobalExceptionHandler {
  @ExceptionHandler(MethodArgumentNotValidException.class)
  ResponseEntity<ApiResponse<Void>> validation(MethodArgumentNotValidException ex) {
    Map<String, String> errors = new TreeMap<>();
    ex.getBindingResult()
        .getFieldErrors()
        .forEach(
            error -> {
              String message = error.getDefaultMessage();
              if (message == null || error.isBindingFailure()) {
                message = "Giá trị không hợp lệ";
              }
              if ("NotBlank".equals(error.getCode())) errors.put(error.getField(), message);
              else errors.putIfAbsent(error.getField(), message);
            });
    return ApiResponse.failure(BAD_REQUEST, "Dữ liệu đầu vào không hợp lệ", errors);
  }

  @ExceptionHandler({
    ConstraintViolationException.class,
    HttpMessageNotReadableException.class,
    MethodArgumentTypeMismatchException.class,
    IllegalArgumentException.class
  })
  ResponseEntity<ApiResponse<Void>> invalid() {
    return ApiResponse.failure(BAD_REQUEST);
  }

  @ExceptionHandler({
    ResourceNotFoundException.class,
    DuplicateResourceException.class,
    BusinessException.class
  })
  ResponseEntity<ApiResponse<Void>> business(ResponseStatusException ex) {
    return ApiResponse.failure(
        HttpStatus.valueOf(ex.getStatusCode().value()), ex.getReason(), null);
  }

  @ExceptionHandler({EmptyResultDataAccessException.class, NoSuchElementException.class})
  ResponseEntity<ApiResponse<Void>> missing() {
    return ApiResponse.failure(NOT_FOUND);
  }

  @ExceptionHandler(DataIntegrityViolationException.class)
  ResponseEntity<ApiResponse<Void>> conflict() {
    return ApiResponse.failure(CONFLICT);
  }

  @ExceptionHandler(AuthenticationException.class)
  ResponseEntity<ApiResponse<Void>> unauthenticated() {
    return ApiResponse.failure(UNAUTHORIZED);
  }

  @ExceptionHandler(AccessDeniedException.class)
  ResponseEntity<ApiResponse<Void>> forbidden() {
    return ApiResponse.failure(FORBIDDEN);
  }

  @ExceptionHandler(DataAccessResourceFailureException.class)
  ResponseEntity<ApiResponse<Void>> unavailable() {
    return ApiResponse.failure(SERVICE_UNAVAILABLE);
  }

  @ExceptionHandler(Exception.class)
  ResponseEntity<ApiResponse<Void>> fallback(Exception ex) {
    if (ex instanceof ErrorResponse error) {
      HttpStatus status = HttpStatus.resolve(error.getStatusCode().value());
      if (status != null) return ApiResponse.failure(status);
    }
    return ApiResponse.failure(INTERNAL_SERVER_ERROR);
  }
}
