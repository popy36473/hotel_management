package vn.hotel.shared;

/** Internal, one record per reserved room-night. */
public record RoomBlock(Long roomId, boolean confirmed) {}
