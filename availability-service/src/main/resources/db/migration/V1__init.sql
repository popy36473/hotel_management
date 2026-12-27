create table holds(id varchar(36) primary key,room_id varchar(36),expires timestamp with time zone,confirmed boolean);
create table nights(room_id varchar(36), stay_date date, booking_id varchar(36) references holds(id) on delete cascade,primary key(room_id,stay_date));
