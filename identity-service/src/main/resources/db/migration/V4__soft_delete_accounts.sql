alter table accounts add column deleted boolean default false not null;
alter table accounts add column deleted_at timestamp;
