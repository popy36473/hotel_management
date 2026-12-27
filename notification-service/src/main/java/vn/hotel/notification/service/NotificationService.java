package vn.hotel.notification.service;

import java.util.List;
import vn.hotel.notification.dto.response.NoticeResponse;
import vn.hotel.shared.Event;

public interface NotificationService {
  void recordNotice(String topic, Event e);

  List<NoticeResponse> list(Long userId);
}
