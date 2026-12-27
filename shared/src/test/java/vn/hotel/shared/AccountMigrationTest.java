package vn.hotel.shared;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.file.Path;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

class AccountMigrationTest {
  private final String legacy = UUID.randomUUID().toString();

  private JdbcTemplate database(String name) {
    return new JdbcTemplate(
        new DriverManagerDataSource(
            "jdbc:h2:mem:"
                + name
                + UUID.randomUUID()
                + ";MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
            "sa",
            ""));
  }

  private void migrate(JdbcTemplate db, String name, String target) {
    var location =
        Path.of("..", name + "-service", "src/main/resources/db/migration")
            .toAbsolutePath()
            .normalize();
    Flyway.configure()
        .dataSource(db.getDataSource())
        .locations("filesystem:" + location)
        .target(target)
        .load()
        .migrate();
  }

  @Test
  void missingMappingStopsBeforeChangingGuestData() {
    JdbcTemplate guest = database("unmapped");
    migrate(guest, "guest", "3.1");
    guest.update("insert into guests(id) values (?)", legacy);
    assertThrows(org.flywaydb.core.api.FlywayException.class, () -> migrate(guest, "guest", "4"));
    assertEquals(legacy, guest.queryForObject("select id from guests", String.class));
  }

  @Test
  void upgradePreservesOwnershipAndOldMessages() {
    JdbcTemplate identity = database("identity");
    migrate(identity, "identity", "2");
    identity.update("insert into accounts(id,email) values (?,?)", legacy, "old@example.org");
    identity.update("insert into sessions(digest,user_id) values ('session',?)", legacy);
    migrate(identity, "identity", "3");
    migrate(identity, "identity", "4");
    assertEquals(
        1,
        identity.queryForObject(
            "select count(*) from accounts where deleted = false and deleted_at is null",
            Integer.class));
    Long id =
        identity.queryForObject(
            "select account_id from account_id_map where legacy_id=?", Long.class, legacy);
    assertEquals(id, identity.queryForObject("select user_id from sessions", Long.class));
    identity.update("insert into accounts(email) values ('new@example.org')");
    assertTrue(identity.queryForObject("select max(id) from accounts", Long.class) > id);

    for (String service : new String[] {"guest", "booking", "billing", "notification"}) {
      JdbcTemplate db = database(service);
      migrate(db, service, "3.1");
      String table =
          switch (service) {
            case "guest" -> "guests";
            case "booking" -> "bookings";
            case "billing" -> "invoices";
            default -> "notices";
          };
      String pk =
          switch (service) {
            case "billing" -> "booking_id";
            case "notification" -> "event_id";
            default -> "id";
          };
      String column = service.equals("guest") ? "id" : "customer";
      if (service.equals("guest")) db.update("insert into guests(id) values (?)", legacy);
      else db.update("insert into " + table + "(" + pk + ",customer) values ('B',?)", legacy);
      db.update("insert into account_id_map values (?,?)", legacy, id);
      migrate(db, service, "4");
      assertEquals(id, db.queryForObject("select " + column + " from " + table, Long.class));

      Events events = new Events(db, new ObjectMapper());
      Event event =
          events.read(
              """
              {"eventId":"e","id":"B","owner":"%s","revision":1,"amount":100,"fail":false}
              """
                  .formatted(legacy));
      assertEquals(id, event.owner());
      assertEquals("B", event.id());
      assertTrue(events.first(event));
      assertFalse(events.first(event));
    }
  }
}
