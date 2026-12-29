create table refund_accounts (
  booking_id varchar(36) primary key references invoices(booking_id),
  encrypted varchar(1024) not null,
  revision varchar(36) not null,
  handler bigint,
  submitted_at timestamp with time zone default current_timestamp not null,
  claimed_at timestamp with time zone
);
create index ix_invoice_customer_state on invoices(customer,state);
