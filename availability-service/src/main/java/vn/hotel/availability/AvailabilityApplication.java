package vn.hotel.availability;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.cloud.openfeign.EnableFeignClients;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication(scanBasePackages = "vn.hotel")
@EnableScheduling
@EnableFeignClients
public class AvailabilityApplication {
  public static void main(String[] args) {
    SpringApplication.run(AvailabilityApplication.class, args);
  }
}
