-- Find all blocked rooms for a single hotel day without scanning every stay.
create index ix_nights_stay_date on nights(stay_date, booking_id);
