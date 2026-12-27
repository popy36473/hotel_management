package vn.hotel.identity.config;

import java.net.URL;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.stereotype.Component;
import vn.hotel.identity.service.AuthService;

@Component
@RequiredArgsConstructor
public class AdminBootstrap implements ApplicationRunner {
  private final AuthService service;
  private final ConfigurableEnvironment environment;

  @Override
  public void run(ApplicationArguments args) {
    String password = (String) environment.getSystemEnvironment().get("HOTEL_ADMIN_PASSWORD");
    service.bootstrap(password, isLocal());
  }

  private boolean isLocal() {
    String[] profiles = environment.getActiveProfiles();
    if (profiles.length > 0) {
      return profiles.length == 1 && "local".equals(profiles[0]);
    }
    // IntelliJ and bootRun use a classes directory. A packaged JAR needs explicit local opt-in.
    URL source = AdminBootstrap.class.getResource("AdminBootstrap.class");
    return source != null && "file".equals(source.getProtocol());
  }
}
