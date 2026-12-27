package vn.hotel.availability.scheduler;

import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import vn.hotel.availability.service.AvailabilityService;

@Component
@RequiredArgsConstructor
public class HoldExpiryJob {
  private final AvailabilityService service;

  @Scheduled(fixedDelay = 10000)
  public void expire() {
    service.expire();
  }
}
