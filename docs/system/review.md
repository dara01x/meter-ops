# Office review (phases 18-20, built 2026-12-11)

One flow: the reviewer checks a record, accepts it or returns it with reasons; the supervisor fixes and sends it again. Design copy: `docs/artifacts/phase-18-office-review.html`.

## Database (migration `20261211200000_office_review`, additive)
- `installations` gains `checks jsonb` (filled by trigger `installation_review_checks`), `return_reasons text[]` (photo, serial, customer, reading, far, other), `retake_photos text[]` (old, new, final, seal_bottom, seal_top, coupon), `resent_at`.
- `installation_events` = history (sent, accepted, returned, sent_again, reopened, edited; who, when, note, reasons, photos, changes, `client_id` unique). Written by trigger `installation_log`, which also logs the mini form's reviews and edits. RLS read follows `installations`.
- `review_installation(id, accept, reasons, note, photos)`: office/admin only. `resend_installation(id, client, fields, photos)`: the supervisor's own returned record only; allowed fields: new/old serial, new/old reading, technician, meter type, notes, customer, GPS; photos must exist under `<uid>/<client>/<key>.jpg`; the same client id twice is kept once.
- Flag kinds in `checks`: serial, account, far, gps, other, hour, late, work, area. Return reasons are a fixed list (not on Lists).

## Screens
- **Reviewer:** `src/pages/review/` (`ReviewPage` list: tabs Pending / Returned / Accepted / All with counts, filters for range (default 30 days), team, type, warnings only, search; `ReviewPanel`: tabs Photos & map / Checks / History; return form with reason chips, tap photos to retake, note; keys A accept, R return, arrows, Esc; `MiniMap` = customer blue, install gold, transformer navy; `reviewModel.ts` = pure logic + tests). A re-sent record shows as "Sent again" and goes to the top of Pending (oldest first). Data: `src/data/review.ts`. Encroachment records are reviewed too (since 2026-12-12) with an "Encroachment" mark; no payment parts are read here, and the account check says there is no account to check.
- **Supervisor:** `src/pages/field/ReturnedBox.tsx` on Today (reasons, note, Fix button, "waiting" while queued) and `FixReturned.tsx` (retake only the asked photos, change fields, send only what changed). Offline or network error: saved as an outbox item of kind `fix` and sent by itself.

## Notes and limits
- **Records page (phase 31 part 4, 2026-12-17):** the viewer's page is this page read-only (`<ReviewPage readOnly />` for `/records`): opens on "All", no Accept/Return/Edit/Delete, no seals sheet; Excel of the records on screen.
- **Hidden pages finished (2026-12-17, Dara: "Yes as suggested"):** the manager has Records too (menu after Meters; migration `20261217100000_manager_reads_records`: SELECT on installations and on their photos for `manager`). The supervisor has **My records** (`/mine`, tab after Today): the same read-only page; the database shows them only their own meters, photos and history; no team filter. Teams, Settings and the reviewer's Records dropped (on Lists / the Review page's "All" tab).
- **Phase 31 part 2 (2026-12-17):** the panel shows both seal numbers ("from the photo, check it" when read from photos) and an encroachment customer's phone; numbers in equal-width digit boxes (`EqNum` in `ReviewBits.tsx`). Under Accept/Return: Edit, Make encroachment (not on encroachment records), Delete forever (`src/pages/review/OfficeTools.tsx`, data in `src/data/review.ts`). Above the list: Excel (records on screen, mini form columns without the payment plan) and the seals sheet (company layout, right to left). Reviewer and admin only. Edits are direct updates (column grants); the history tab does not list them.
- MapLibre's own CSS overrides Tailwind's `absolute` on its container: give the map box `position:absolute` as an inline style or it has height 0.
- "Wrong customer" reason: the supervisor has no customer picker yet (the function supports `customer_id`).
- Admin's menu has no Review entry; manager's Records page is still a placeholder.
- 112 of the 205 old meters get the "account not in network data" warning (the network data covers East Baqubah only).
- Tested live: reviewer on computer and phone (Arabic, English), supervisor on phone online and offline; temporary accounts and data deleted.
