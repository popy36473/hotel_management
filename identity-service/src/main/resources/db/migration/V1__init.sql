create table accounts(id varchar(36) primary key,email varchar(255) unique not null,hash varchar(100),role varchar(32));
create table sessions(digest varchar(64) primary key, user_id varchar(36) references accounts(id), expires timestamp with time zone);
