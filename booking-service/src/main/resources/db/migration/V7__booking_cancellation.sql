alter table bookings add column cancelled_at timestamp with time zone;
alter table bookings add column cancelled_by bigint;
alter table bookings add column cancellation_reason varchar(240);
