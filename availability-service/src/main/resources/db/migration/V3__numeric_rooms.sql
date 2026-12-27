-- Không bỏ giữ phòng hoặc đêm nào khi thiếu ánh xạ hay sai liên kết.
insert into room_id_map (legacy_id, room_id)
select distinct h.room_id, cast(null as bigint)
from holds h left join room_id_map m on m.legacy_id=h.room_id
where m.room_id is null or h.confirmed is null or (not h.confirmed and h.expires is null)
union
select distinct n.room_id, cast(null as bigint)
from nights n left join holds h on h.id=n.booking_id
where h.id is null or h.room_id<>n.room_id;

alter table nights rename to nights_legacy;
alter table holds rename to holds_legacy;

create table holds (
    id varchar(36) primary key,
    room_id bigint not null,
    expires timestamp with time zone,
    confirmed boolean not null
);
create index ix_holds_room on holds(room_id);
create table nights (
    room_id bigint not null,
    stay_date date not null,
    booking_id varchar(36) not null references holds(id) on delete cascade,
    primary key(room_id,stay_date)
);
insert into holds(id, room_id, expires, confirmed)
select h.id, m.room_id, h.expires, h.confirmed
from holds_legacy h join room_id_map m on m.legacy_id=h.room_id;
insert into nights(room_id, stay_date, booking_id)
select m.room_id, n.stay_date, n.booking_id
from nights_legacy n join room_id_map m on m.legacy_id=n.room_id;
