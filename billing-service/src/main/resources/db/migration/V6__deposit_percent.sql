-- Keep the rate used at creation. Existing orders only have a known amount.
alter table booking_deposits add column deposit_percent integer check (deposit_percent between 1 and 100);
