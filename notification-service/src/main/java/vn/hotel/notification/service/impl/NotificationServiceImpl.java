package vn.hotel.notification.service.impl;

import java.time.LocalDateTime;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.hotel.notification.dto.response.NoticeResponse;
import vn.hotel.notification.entity.Notice;
import vn.hotel.notification.mapper.NoticeMapper;
import vn.hotel.notification.repository.NoticeRepository;
import vn.hotel.notification.service.NotificationService;
import vn.hotel.shared.Event;
import vn.hotel.shared.Events;

@Service
@Transactional
@RequiredArgsConstructor
public class NotificationServiceImpl implements NotificationService {
  private final NoticeRepository notices;
  private final NoticeMapper mapper;
  private final Events events;

  @Override
  public void recordNotice(String topic, Event e) {
    if (events.first(e))
      notices.save(new Notice(e.eventId(), e.owner(), e.id(), topic, LocalDateTime.now()));
  }

  @Transactional(readOnly = true)
  @Override
  public List<NoticeResponse> list(Long userId) {
    return notices.findAllByCustomerOrderBySentAtDesc(userId).stream()
        .map(mapper::toResponse)
        .toList();
  }
}
