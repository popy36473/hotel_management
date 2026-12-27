-- Abort before changing business tables when a legacy owner cannot be resolved.
insert into account_id_map (legacy_id, account_id)
select distinct t.customer, cast(null as bigint)
from notices t left join account_id_map m on m.legacy_id = t.customer
where m.account_id is null;

alter table notices rename column customer to legacy_customer;
alter table notices add column customer bigint;
update notices set customer = (
    select m.account_id from account_id_map m where m.legacy_id = notices.legacy_customer
);
alter table notices alter column customer set not null;
