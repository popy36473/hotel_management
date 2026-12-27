-- Preserve the actual stay and the room description at the time of sale.
-- Legacy records lack these observations. Planned dates are not actual check-outs.
alter table bookings add column checked_in_on date;
alter table bookings add column checked_out_on date;
alter table bookings add column booked_type varchar(100);
alter table bookings add column booked_number varchar(20);
create index ix_bookings_created on bookings(created);
create index ix_bookings_arrivals on bookings(state,arrival);
create index ix_bookings_departures on bookings(state,departure);
create index ix_bookings_stay on bookings(checked_out_on,checked_in_on);
