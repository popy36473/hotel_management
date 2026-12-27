-- Abort before changing business tables when a legacy owner cannot be resolved.
insert into account_id_map (legacy_id, account_id)
select distinct t.customer, cast(null as bigint)
from bookings t left join account_id_map m on m.legacy_id = t.customer
where m.account_id is null;

alter table bookings rename column customer to legacy_customer;
alter table bookings add column customer bigint;
update bookings set customer = (
    select m.account_id from account_id_map m where m.legacy_id = bookings.legacy_customer
);
alter table bookings alter column customer set not null;
alter table bookings add constraint uq_booking_request unique (customer, request_key);
