package vn.hotel.shared;

/** Correlate delete checks by UUID. Status changes only need the live occupancy reply. */
public final class RoomUsage {
  public static final String OCCUPANCY = "occupancy:";
  public static final String QUERY = "room.usage.query";
  public static final String BOOKINGS = "room.usage.bookings";
  public static final String HOLDS = "room.usage.holds";
  public static final String BUSY = "BUSY";
  public static final String FREE = "FREE";

  private RoomUsage() {}
}
