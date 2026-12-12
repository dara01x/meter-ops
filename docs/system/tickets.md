# Technical tickets (phases 25-26, built 2026-12-12)

A ticket (TK-0001…) comes from a meter's technical issue (phase 23) and is assigned to a technical engineer.
Design copies: `docs/artifacts/phase-25-tickets.html` (open, assign), `docs/artifacts/phase-26-ticket-work.html` (work, check, close, reopen).

## Database (migration `20261212180000_tickets`, additive; the mini form is untouched)
- `tickets`: code, installation, issue (unique), priority normal/urgent, what is needed (500), status (the contract's six: open, assigned, in_progress, repaired, waiting_check, closed), engineer, assigned by/at, opened by/at, closed by/at, client id. **One ticket not closed per meter** (unique partial index). Counter `private.ticket_seq`.
- `ticket_events`: every step (opened, assigned, reassigned, and the phase 26 kinds), engineer, note, by, at. Nothing is deleted.
- Read: control, admin, engineer, manager, office. Changes only through functions (control room and admin):
  - `open_ticket(installation, reason, priority, need, engineer, client)`: accepted meters only; uses the meter's open issue, or records one with the reason ("other" needs the text); with an engineer the status starts "assigned". Same client id = same ticket.
  - `assign_ticket(ticket, engineer, reason)`: only while open/assigned; active engineers only; the same engineer changes nothing; moving to another engineer needs a reason (event `reassigned`).
  - `tickets_list()`, `ticket_history(id)`, `ticket_engineers()` (active engineers with their open count).
  - `close_meter_issue` now refuses an issue whose ticket is not closed (the ticket closes it in phase 26).

## Phase 26: the work (migration `20261212220000_ticket_work`, additive)
- `tickets` gains the current round of work: `started_at`, `repaired_at`, `repair_note` (500), `repair_photos`, `sent_check_at`; `ticket_events` gains `photos`.
- Bucket **`ticket-photos`** (private, 10 MB, jpeg/png/webp), path `{ticket id}/{uuid}.jpg`. Upload only by the ticket's engineer (or admin) while in progress / repair completed (`private.ticket_photo_upload_ok`); read by whoever reads tickets. No update, no delete.
- Steps (each a function; the engineer's steps only for the ticket's engineer or the admin, `private.ticket_for_engineer`):
  - `start_ticket`: assigned → in progress (again = nothing).
  - `repair_ticket(note, photos)`: note required, 1-3 photos that exist in the ticket's folder → repair completed (can be saved again).
  - `unrepair_ticket`: repair completed → in progress (event `started` with note `back`).
  - `send_ticket_check`: repair completed → waiting for the control room check.
  - `check_ticket(ok, note)` (control room, admin; note required): fixed → closed, and the meter's technical issue closes with `TK-…: note`; not fixed → in progress with the same engineer (event `checked_bad`).
  - `reopen_ticket(reason, engineer)` (control room, admin): closed → assigned; uses the meter's open issue or records a new one with the old reason; one not-closed ticket per meter still holds.
  - `assign_ticket` now also moves a ticket in progress (reason needed; the new engineer starts again).
- `tickets_list()` adds the work columns, `closed_by`, and the meter's communication now (`comm`, `comm_at`, latest check not undone). `ticket_history` adds `photos`.

## Screens (`src/pages/tickets/`, data `src/data/tickets.ts`)
- **Tickets page** (menu: control room, admin, engineer): status chips with counts, filters engineer / not assigned / priority / team, search (TK, INS, name, meter No., engineer; Arabic digits). Not closed first, urgent first, then oldest. `ticketsModel.ts` + tests.
- **TicketPanel**: the six steps, issue, priority, opened by, age, what is needed, links "Open the meter" (`/meters?open=id`) and Google Maps, assign / move (radio list with open counts; reason box when moving; also while in progress), history (with photo counts).
  - Engineer (phase 26): "Start work"; then "What did you fix?" + 1-3 photos (camera, made smaller on the phone, uploaded on "Repair completed"); then "Send for the control room check" or "Back to In progress". A ticket sent back shows the control room's reason at the top.
  - Control room (phase 26): on "Waiting for check": what was fixed, the photos, the meter now (communication, last check, marked if older than the repair), times (start, repair, so far), a note, then "Fixed · close" or "Not fixed · back to the engineer". On a closed ticket: closed by, whole time, "Reopen the ticket" (reason + engineer, same one by default).
- **Engineer**: starts on "Mine (n)": their tickets not closed, urgent first, with "assigned to you … ago"; "All tickets" shows the full list, read only.
- **Meters page**: the issue column shows the ticket number; the meter panel has "Open a technical ticket" (`OpenTicketDialog.tsx`) when the meter has no open ticket, and a link to the ticket when it has one ("Close issue" is hidden then). `/tickets?open=id` opens a ticket.

## Notes
- No real engineer account exists yet: the admin makes one (role `engineer`) before tickets can be assigned.
- Tested live 2026-12-12 (phase 25 and phase 26) with a temporary control account and two temporary engineers; test data deleted, counter reset.
- Not in phase 26: offline work for the engineer, messages to the engineer, spare parts from stock (phase 27).
- Deleting test photos: the bucket has no delete rule, so cleanup removes the rows in SQL with `set_config('storage.allow_delete_query','true',true)`; the files themselves stay in storage, unreachable.
