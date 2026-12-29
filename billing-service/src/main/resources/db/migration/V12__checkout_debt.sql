-- The original amount records the confirmation, never a second running balance.
alter table invoices add column debt_amount bigint;
alter table invoices add column debt_staff bigint;
alter table invoices add column debt_reason varchar(240);
alter table invoices add column debt_room bigint;
alter table invoices add column debt_at timestamp with time zone;
alter table invoices add column debt_key varchar(80);
alter table invoices add constraint debt_instruction check (
  (debt_amount is null and debt_staff is null and debt_reason is null
   and debt_room is null and debt_at is null and debt_key is null)
  or (debt_amount is not null and debt_amount>0 and debt_staff is not null
    and debt_reason is not null and debt_room is not null and debt_at is not null and debt_key is not null)
);
create index ix_debt_at on invoices(debt_at);
alter table final_payments add column released_by bigint;
alter table final_payments add column released_at timestamp with time zone;
alter table final_payments add column release_reason varchar(40);
alter table final_payments add column provider_status varchar(40);
alter table final_payments add column provider_received bigint;
alter table final_payments add column funds_observed boolean default false not null;
alter table final_payments add column issue_reason varchar(40);
alter table final_payments add column debt_collection boolean default false not null;
-- Do not invent timestamps for historical deposits.
alter table booking_deposits add column created_at timestamp with time zone;
alter table booking_deposits alter column created_at set default current_timestamp;
