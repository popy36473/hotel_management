-- For existing installations, load the complete mapping from Identity before V4.
create table account_id_map (
    legacy_id varchar(36) primary key,
    account_id bigint unique not null check (account_id > 0)
);
