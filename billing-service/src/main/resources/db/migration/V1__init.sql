create table invoices(booking_id varchar(36) primary key, customer varchar(36), room_total bigint,extras bigint default 0, state varchar(30), rev int);
create table charges(id varchar(36) primary key,booking_id varchar(36) references invoices(booking_id),label varchar(120),amount bigint);
