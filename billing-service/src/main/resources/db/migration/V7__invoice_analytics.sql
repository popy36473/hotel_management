-- No backfill from the hold deadline or the planned departure.
alter table invoices add column checked_out_on date;
alter table booking_deposits add column credited_at timestamp with time zone;
create index ix_invoices_closed on invoices(checked_out_on,state);
create index ix_deposits_credited on booking_deposits(status,credited_at);
create table invoice_reporting_start (business_day date not null);
insert into invoice_reporting_start (business_day)
values (cast(current_timestamp at time zone 'Asia/Ho_Chi_Minh' as date));
