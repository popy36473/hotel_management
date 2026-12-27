-- Dừng nếu còn đơn chưa ánh xạ, kể cả đơn đã hủy hoặc trả phòng.
insert into room_id_map (legacy_id, room_id)
select distinct b.room_id, cast(null as bigint)
from bookings b left join room_id_map m on m.legacy_id=b.room_id
where m.room_id is null;

alter table bookings rename column room_id to legacy_room_id;
alter table bookings add column room_id bigint;
update bookings set room_id = (select m.room_id from room_id_map m where m.legacy_id=bookings.legacy_room_id);
alter table bookings alter column room_id set not null;
create index ix_bookings_room_state on bookings(room_id,state);
