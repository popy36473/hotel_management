create table notices(event_id varchar(70) primary key,customer varchar(36),booking_id varchar(36),kind varchar(60),sent_at timestamp default current_timestamp);
