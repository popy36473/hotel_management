-- Keep a receipt after the cleaner finishes. A delayed checkout retry must not
-- put a clean room (or its next guest) back in the cleaning queue.
create table checkout_cleaning (
    booking_id varchar(36) primary key,
    room_id bigint not null references rooms(id),
    requested_at timestamp with time zone not null default current_timestamp
);
