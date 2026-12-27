package vn.hotel.shared;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class Events {
  private final JdbcTemplate db;
  private final ObjectMapper json;

  public Events(JdbcTemplate db, ObjectMapper json) {
    this.db = db;
    this.json = json;
  }

  public void send(String topic, Event event) {
    try {
      db.update(
          "insert into outbox(topic,payload,entity_id) values(?,?,?)",
          topic,
          json.writeValueAsString(event),
          event.id());
    } catch (JsonProcessingException e) {
      throw new IllegalStateException(e);
    }
  }

  public Event read(String text) {
    try {
      ObjectNode payload = (ObjectNode) json.readTree(text);
      // Older outbox rows and retained Kafka messages can still carry UUID owners.
      if (payload.path("owner").isTextual()) {
        String legacy = payload.get("owner").asText();
        Long id =
            db.queryForObject(
                "select account_id from account_id_map where legacy_id = ?", Long.class, legacy);
        payload.put("owner", id);
        if (legacy.equals(payload.path("id").asText())) payload.put("id", id.toString());
      }
      return json.treeToValue(payload, Event.class);
    } catch (Exception e) {
      throw new IllegalArgumentException(e);
    }
  }

  // Call inside the same transaction as the business update.
  public boolean first(Event e) {
    if (db.queryForObject("select count(*) from inbox where event_id=?", Integer.class, e.eventId())
        > 0) return false;
    db.update("insert into inbox values(?)", e.eventId());
    return true;
  }
}
