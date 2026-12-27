create index ix_invoices_pending_checkout on invoices(frozen, checked_out_on, state, booking_id);
