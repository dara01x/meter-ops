<!-- How the encroachment payments work in the full app (phase 31 part 3, built 2026-12-17). Keep it true. -->

# Payments (encroachment customers)

An encroachment customer has no account number and pays for the meter: in full, in 2 or in 3 monthly instalments.
The field form records the plan and the first payment (received at installation); the database makes the schedule.
The mini form has the same screens (`docs/system/mini-form.md`); both read the same tables.

## Database (no change in phase 31; built 2026-12-11/13 for the mini form)
- `encroachment_plans` (instalments → amount each; everyone reads, the admin updates).
- `encroachment_payments` (one row per instalment: due date, paid on, receipt) and `encroachment_payment_log` (paid / cancelled, who, when).
- View `encroachment_accounts`: paid, left to pay, next due, days overdue, `pay_status` paid / owe / late.
- Functions: `record_encroachment_payment`, `cancel_encroachment_payment`, `set_encroachment_phone`, `mark_encroachment` (office turns an older record into encroachment).
- Rules: only `payments` and `admin` read payments and the log; `payments` reads only encroachment records and their photos.

## Screens
- Role `payments` (Payments officer): menu Payments + My account. The admin also has Payments.
- `src/pages/payments/PaymentsPage.tsx`, data `src/data/payments.ts`: counters (all, still owe, late, paid in full), received and left to collect, search (name, phone, meter, number), team and plan filters, Excel of the list. Late first, then the soonest due.
- A customer (beside the list on a computer, full screen on the phone): phone (tap to call, edit), paid and left, each instalment, the history, the photos; Record payment (date, receipt, note; amount fixed by the plan) and Cancel a payment (the last received one, reason required).
- Lists page (admin): "Encroachment plan amounts" box at the end; new amounts apply to new installations only.
- **Manager (2026-12-21, migration `20261221100000_manager_payments`):** the manager has the Payments page with every action (read rules on payments and the log; `record_encroachment_payment`, `cancel_encroachment_payment`, `set_encroachment_phone` accept `manager`). Tested in a rolled-back transaction (58 accounts as for the payments officer; record then cancel).
- **Delete with a note (2026-12-26, client edit, design https://claude.ai/artifact/1RAPJZovMUgLU99nHN6Lh8, migration `20261226090000_payments_delete_with_note`):** table `encroachment_removals` (one row per delete, closed when brought back; only one open per customer); functions `remove_encroachment(id, reason 3-500)`, `restore_encroachment(id)`, `encroachment_removed()` (the Deleted list with the paid amount and the name); trigger `encroachment_payment_not_removed` refuses payments on a deleted customer (an old page). Nothing is erased. Screens: tabs Customers / Deleted, `src/pages/payments/Deleted.tsx` (window with quick reasons, warning when money was received; the Deleted cards with "Bring back"). The mini form has the same (`drawGone`, `goneDialog` in `app.js`).

- **Where it was paid (2026-12-26, client edit, design https://claude.ai/artifact/CcmqMHr7oCTiLTwm9FrWp1, migration `20261226160000_payment_place`):** `home` / `company` in `installations.first_paid_place` (sent by both field forms), copied by `private.encroachment_schedule` to `encroachment_payments.paid_place` and `encroachment_payment_log.paid_place`. `record_encroachment_payment` has a second form with `p_place` (required there); the one with four arguments stays for phones on an old page and saves no place. Cancelling clears the place; the history keeps it. Empty = recorded before the choice, or by `mark_encroachment`. Full app: `src/components/PlaceChoice.tsx`; mini form: `placeBox`.
