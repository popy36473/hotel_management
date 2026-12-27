package vn.hotel.shared;

import static org.junit.jupiter.api.Assertions.*;

import java.nio.file.Path;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.FlywayException;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

class RoomMigrationTest {
  private JdbcTemplate database(String name, String target) {
    JdbcTemplate db =
        new JdbcTemplate(
            new DriverManagerDataSource(
                "jdbc:h2:mem:"
                    + UUID.randomUUID()
                    + ";MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
                "sa",
                ""));
    migrate(db, name, target);
    return db;
  }

  private void migrate(JdbcTemplate db, String name, String target) {
    Path dir =
        Path.of("..", name + "-service", "src/main/resources/db/migration")
            .toAbsolutePath()
            .normalize();
    Flyway.configure()
        .locations("filesystem:" + dir)
        .dataSource(db.getDataSource())
        .target(target)
        .load()
        .migrate();
  }

  @Test
  void multipleHotelsStopBeforeRename() {
    var db = database("hotel", "2");
    db.update("insert into hotels values('H2','Second')");
    assertThrows(FlywayException.class, () -> migrate(db, "hotel", "3"));
    assertEquals(
        2, db.queryForObject("select count(*) from rooms where hotel_id='H1'", Integer.class));
  }

  @Test
  void unknownRoomTypeCannotBeSilentlyReplaced() {
    var db = database("hotel", "2");
    db.update("update rooms set room_type='Other' where id='101'");
    assertThrows(FlywayException.class, () -> migrate(db, "hotel", "3"));
    assertEquals(
        "Other", db.queryForObject("select room_type from rooms where id='101'", String.class));
  }

  @Test
  void missingMapStopsBeforeConvertingBookingsOrHolds() {
    var b = database("booking", "4.1");
    b.update("insert into bookings(id,customer,room_id) values('B',1,'abc')");
    assertThrows(FlywayException.class, () -> migrate(b, "booking", "5"));
    assertEquals("abc", b.queryForObject("select room_id from bookings", String.class));
    var a = database("availability", "2.1");
    a.update("insert into holds values('B','abc',current_timestamp,true)");
    assertThrows(FlywayException.class, () -> migrate(a, "availability", "3"));
    assertEquals("abc", a.queryForObject("select room_id from holds", String.class));
  }

  @Test
  void legacyIdsStayConsistentAcrossThreeDatabases() {
    var h = database("hotel", "2");
    String legacy = UUID.randomUUID().toString();
    h.update("insert into rooms values(?,'H1','312','  fAmIlY  ','TV',4,700000,false)", legacy);
    migrate(h, "hotel", "3");
    Long id =
        h.queryForObject("select room_id from room_id_map where legacy_id=?", Long.class, legacy);
    assertEquals(
        id,
        h.queryForObject(
            "select id from rooms where room_number='312' and floor=3 and room_type='FAMILY' and"
                + " amenities='TV' and status='INACTIVE'",
            Long.class));
    var b = database("booking", "4.1");
    var a = database("availability", "2.1");
    b.update(
        "insert into bookings(id,customer,room_id,rate,total,state)"
            + " values('B',1,?,500000,1000000,'CONFIRMED')",
        legacy);
    a.update("insert into holds values('B',?,current_timestamp,true)", legacy);
    a.update("insert into nights values(?,current_date,'B')", legacy);
    for (var db : java.util.List.of(b, a))
      db.update("insert into room_id_map values(?,?)", legacy, id);
    migrate(b, "booking", "5");
    migrate(a, "availability", "3");
    assertEquals(
        id,
        b.queryForObject(
            "select room_id from bookings where rate=500000 and total=1000000", Long.class));
    assertEquals(id, a.queryForObject("select room_id from holds where confirmed", Long.class));
    assertEquals(id, a.queryForObject("select room_id from nights", Long.class));
    a.update("delete from holds where id='B'");
    assertEquals(0, a.queryForObject("select count(*) from nights", Integer.class));
  }

  @Test
  void unmappedTypeStopsV4BeforeDroppingLegacyColumns() {
    var db = database("hotel", "3");
    // Mô phỏng một bản V3 đã tùy biến danh mục loại phòng ngoài năm giá trị chuẩn.
    db.execute("alter table rooms rename column room_type to original_type");
    db.execute("alter table rooms add column room_type varchar(20)");
    db.update("update rooms set room_type=original_type");
    db.update("update rooms set room_type='UNKNOWN' where room_number='102'");
    assertThrows(FlywayException.class, () -> migrate(db, "hotel", "4"));
    assertEquals(
        1,
        db.queryForObject(
            "select count(*) from rooms where room_number='102' and room_type='UNKNOWN'"
                + " and price_per_night=350000 and capacity=2 and amenities='WiFi'",
            Integer.class));
  }

  @Test
  void normalizesRoomsOnceAndPreservesIdsAndHistory() {
    var db = database("hotel", "3");
    db.update("update rooms set deleted=true, description='Cũ' where room_number='101'");
    String roomData = "select id, room_number, deleted, description from rooms order by id";
    var before = db.queryForList(roomData);
    migrate(db, "hotel", "4");
    assertEquals(before, db.queryForList(roomData));
    assertEquals(5, db.queryForObject("select count(*) from room_types", Integer.class));
    assertEquals(2, db.queryForObject("select count(*) from room_id_map", Integer.class));
    assertEquals(
        300000L,
        db.queryForObject(
            "select t.price_per_night from rooms r join room_types t on r.room_type_id=t.id"
                + " where r.room_number='102' and t.name='STANDARD'",
            Long.class));
    assertEquals(
        0,
        db.queryForObject(
            "select count(*) from information_schema.columns where table_name='rooms'"
                + " and column_name in ('room_type','capacity','price_per_night','amenities')",
            Integer.class));
    db.update("update room_types set price_per_night=350000 where name='STANDARD'");
    migrate(db, "hotel", "4");
    assertEquals(
        350000L,
        db.queryForObject(
            "select price_per_night from room_types where name='STANDARD'", Long.class));
  }
}
