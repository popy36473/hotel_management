alter table invoices add column final_paid bigint default 0 not null check (final_paid >= 0);
alter table invoices add column refunded bigint default 0 not null check (refunded >= 0);
alter table invoices add column frozen boolean default false not null;
alter table invoices add column reviewing boolean default false not null;
alter table invoices add column pending_code bigint;

-- Separate from 15-digit deposit codes, within JS safe integers.
create sequence final_order start with 1000000000000000 maxvalue 9007199254740991;
create table final_payments (
  id varchar(36) primary key,
  booking_id varchar(36) not null references invoices(booking_id),
  request_key varchar(80) not null,
  staff_id bigint not null,
  method varchar(8) not null check(method in ('CASH','PAYOS')),
  amount bigint not null check(amount>0),
  tendered bigint,
  status varchar(20) not null,
  created_at timestamp with time zone default current_timestamp not null,
  paid_at timestamp with time zone,
  order_code bigint unique,
  expires_at bigint,
  link_id varchar(128) unique,
  checkout_url varchar(2048),
  qr varchar(2048),
  payment_reference varchar(128) unique,
  unique(booking_id,request_key)
);
create index ix_final_paid on final_payments(status,paid_at);
create table payment_reviews (
  order_code bigint not null references final_payments(order_code),
  payment_reference varchar(128) not null,
  received bigint not null,
  currency varchar(16),
  link_id varchar(128),
  observed_at timestamp with time zone default current_timestamp not null,
  primary key(order_code,payment_reference)
);

create view invoice_receipts as
select booking_id, credited_at, amount, status, 'DEPOSIT' as purpose, 'PAYOS' as method
from booking_deposits where status in ('PAID','REVIEW') and credited_at is not null
union all
select booking_id, paid_at, amount, status, 'FINAL_PAYMENT', method
from final_payments where status='PAID' and paid_at is not null;
