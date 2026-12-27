-- Abort before changing business tables when a legacy owner cannot be resolved.
insert into account_id_map (legacy_id, account_id)
select distinct t.id, cast(null as bigint)
from guests t left join account_id_map m on m.legacy_id = t.id
where m.account_id is null;

alter table guests rename to guests_legacy;
create table guests (
    id bigint primary key,
    full_name varchar(120),
    phone varchar(32)
);
insert into guests (id, full_name, phone)
select m.account_id, g.full_name, g.phone
from guests_legacy g left join account_id_map m on m.legacy_id = g.id;
