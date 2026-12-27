-- The original amount is the price of one unit, including on legacy invoices.
alter table charges add column quantity integer default 1 not null check (quantity between 0 and 999);
create index ix_charges_booking on charges(booking_id);

-- Keep the original charge even when quantity reaches zero. Never reuse a request
-- for another operation on the same invoice.
create table charge_changes (
    id varchar(36) primary key,
    charge_id varchar(36) not null references charges(id),
    staff_id bigint not null,
    operation varchar(8) not null check (operation in ('ADD', 'SET')),
    previous_quantity integer not null check (previous_quantity between 0 and 999),
    new_quantity integer not null check (new_quantity between 0 and 999),
    changed_at timestamp with time zone default current_timestamp not null,
    check (previous_quantity <> new_quantity)
);
create index ix_charge_changes_item on charge_changes(charge_id);
