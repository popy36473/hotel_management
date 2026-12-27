create table booking_deposits (
    order_code bigint primary key,
    booking_id varchar(36) not null unique references invoices(booking_id),
    amount bigint not null check (amount > 0),
    expires_at bigint not null,
    status varchar(24) not null,
    link_id varchar(128) unique,
    checkout_url varchar(2048),
    payment_reference varchar(128),
    cancel_required boolean not null default false,
    next_check bigint not null default 0,
    version bigint not null
);
create index deposit_check on booking_deposits(status, next_check);
create index deposit_cancel on booking_deposits(cancel_required, next_check);
