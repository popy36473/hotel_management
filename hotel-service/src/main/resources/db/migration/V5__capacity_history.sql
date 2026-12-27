-- Daily capacity is the sum of inventory changes through the end of each hotel day.
-- A zero baseline distinguishes the start of measurement from an unknown period.
create table capacity_changes (
  business_day date not null,
  room_delta bigint not null
);
insert into capacity_changes (business_day, room_delta)
select cast(current_timestamp at time zone 'Asia/Ho_Chi_Minh' as date), count(*)
from rooms where deleted = false and status = 'ACTIVE';
create index ix_capacity_changes_day on capacity_changes(business_day);
