package vn.hotel.booking.scheduler;

import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import vn.hotel.booking.service.BookingService;

@Component
@RequiredArgsConstructor
public class BookingJobs {
  private final BookingService service;

  @Scheduled(fixedDelay = 15000)
  public void expire() {
    service.expire();
  }

  @Scheduled(fixedDelay = 60000)
  public void reminders() {
    service.reminders();
  }
}
