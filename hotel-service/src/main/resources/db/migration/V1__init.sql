create table hotels(id varchar(36) primary key,name varchar(100) not null);
create table rooms(id varchar(36) primary key,hotel_id varchar(36) references hotels(id),number varchar(20),room_type varchar(50),amenities varchar(500),capacity int,price bigint,active boolean,unique(hotel_id,number));
insert into hotels values('H1','Hanoi Demo');
insert into rooms values('101','H1','101','Deluxe','WiFi, TV',2,500000,true);
insert into rooms values('102','H1','102','Standard','WiFi',2,350000,true);
