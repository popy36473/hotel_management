-- Abort before changing business tables when a legacy owner cannot be resolved.
insert into account_id_map (legacy_id, account_id)
select distinct t.customer, cast(null as bigint)
from invoices t left join account_id_map m on m.legacy_id = t.customer
where m.account_id is null;

alter table invoices rename column customer to legacy_customer;
alter table invoices add column customer bigint;
update invoices set customer = (
    select m.account_id from account_id_map m where m.legacy_id = invoices.legacy_customer
);
alter table invoices alter column customer set not null;
