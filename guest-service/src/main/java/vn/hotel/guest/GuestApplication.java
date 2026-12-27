package vn.hotel.guest;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication(scanBasePackages = "vn.hotel")
@EnableScheduling
public class GuestApplication {
  public static void main(String[] args) {
    SpringApplication.run(GuestApplication.class, args);
  }
}
