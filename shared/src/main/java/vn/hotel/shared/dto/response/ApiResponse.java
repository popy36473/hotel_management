package vn.hotel.shared.dto.response;

import lombok.*;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

@Data
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class ApiResponse<T> {
  private boolean success;
  private String message;
  private T data;
  private Object errors;
  private HttpStatus status;

  public static <T> ResponseEntity<ApiResponse<T>> success(HttpStatus status, T data) {
    String message =
        switch (status) {
          case CREATED -> "Tạo mới thành công";
          case ACCEPTED -> "Đã tiếp nhận yêu cầu";
          default -> "Xử lý thành công";
        };
    return success(status, message, data);
  }

  public static <T> ResponseEntity<ApiResponse<T>> success(
      HttpStatus status, String message, T data) {
    return ResponseEntity.status(status).body(new ApiResponse<>(true, message, data, null, status));
  }

  public static ResponseEntity<ApiResponse<Void>> failure(
      HttpStatus status, String message, Object errors) {
    return ResponseEntity.status(status)
        .body(new ApiResponse<>(false, message, null, errors, status));
  }

  public static ResponseEntity<ApiResponse<Void>> failure(HttpStatus status) {
    String message =
        switch (status) {
          case BAD_REQUEST -> "Dữ liệu đầu vào không hợp lệ";
          case UNAUTHORIZED -> "Thông tin xác thực không hợp lệ hoặc đã hết hạn";
          case FORBIDDEN -> "Không đủ quyền truy cập";
          case NOT_FOUND -> "Không tìm thấy tài nguyên";
          case CONFLICT -> "Dữ liệu trùng hoặc xung đột nghiệp vụ";
          case SERVICE_UNAVAILABLE -> "Dịch vụ tạm thời không khả dụng";
          case METHOD_NOT_ALLOWED -> "Phương thức không được hỗ trợ";
          default -> status.is5xxServerError() ? "Lỗi hệ thống" : "Yêu cầu không hợp lệ";
        };
    return failure(status, message, null);
  }
}
