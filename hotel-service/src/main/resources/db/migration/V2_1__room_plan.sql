-- Chỉ chuẩn bị thông tin để đối chiếu. Chưa thay đổi bảng nghiệp vụ.
create table room_migration_plan (
    legacy_id varchar(36) primary key,
    floor integer,
    room_type varchar(20)
);
insert into room_migration_plan(legacy_id, floor, room_type)
select id,
       case when regexp_replace(trim(number), '^[1-9][0-9]{2,5}$', '') = ''
                      and length(trim(number)) between 3 and 6
            then cast(substring(trim(number), 1, length(trim(number))-2) as integer) end,
       case when upper(trim(room_type)) in ('STANDARD','SUPERIOR','DELUXE','SUITE','FAMILY')
            then upper(trim(room_type)) end
from rooms;
