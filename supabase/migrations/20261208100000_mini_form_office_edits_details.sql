-- Client's request (2026-12-08): the office reviewer corrects a record's typed details when a supervisor got them wrong.
-- Additive: update rights on the typed columns for signed-in users; the existing policy "installations review by office"
-- still allows updates only to office and admin. GPS, photos, who sent it and when stay unchangeable. No history kept (Dara).
grant update (team, customer_account, customer_name, area, feeder, transformer, meter_type,
  old_serial, old_reading, new_serial, notes) on public.installations to authenticated;
