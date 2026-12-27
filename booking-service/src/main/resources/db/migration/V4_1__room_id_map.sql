-- Nhập bản sao ánh xạ từ hotel-service trước bước chuyển dữ liệu cũ.
create table room_id_map (
    legacy_id varchar(36) primary key,
    room_id bigint unique not null check(room_id > 0)
);
