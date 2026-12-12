# Technical tickets (phase 25, built 2026-12-12)

A ticket (TK-0001…) comes from a meter's technical issue (phase 23) and is assigned to a technical engineer.
Design copy: `docs/artifacts/phase-25-tickets.html`. The work steps (start, repair completed, control room check, close, reopen) are phase 26.

## Database (migration `20261212180000_tickets`, additive; the mini form is untouched)
- `tickets`: code, installation, issue (unique), priority normal/urgent, what is needed (500), status (the contract's six: open, assigned, in_progress, repaired, waiting_check, closed), engineer, assigned by/at, opened by/at, closed by/at, client id. **One ticket not closed per meter** (unique partial index). Counter `private.ticket_seq`.
- `ticket_events`: every step (opened, assigned, reassigned, and the phase 26 kinds), engineer, note, by, at. Nothing is deleted.
- Read: control, admin, engineer, manager, office. Changes only through functions (control room and admin):
  - `open_ticket(installation, reason, priority, need, engineer, client)`: accepted meters only; uses the meter's open issue, or records one with the reason ("other" needs the text); with an engineer the status starts "assigned". Same client id = same ticket.
  - `assign_ticket(ticket, engineer, reason)`: only while open/assigned; active engineers only; the same engineer changes nothing; moving to another engineer needs a reason (event `reassigned`).
  - `tickets_list()`, `ticket_history(id)`, `ticket_engineers()` (active engineers with their open count).
  - `close_meter_issue` now refuses an issue whose ticket is not closed (the ticket closes it in phase 26).

## Screens (`src/pages/tickets/`, data `src/data/tickets.ts`)
- **Tickets page** (menu: control room, admin, engineer): status chips with counts (the phase 26 ones dashed), filters engineer / not assigned / priority / team, search (TK, INS, name, meter No., engineer; Arabic digits). Not closed first, urgent first, then oldest. `ticketsModel.ts` + tests.
- **TicketPanel**: the six steps, issue, priority, opened by, age, what is needed, links "Open the meter" (`/meters?open=id`) and Google Maps, assign / move (radio list with open counts; reason box when moving), history.
- **Engineer**: starts on "Mine (n)": their tickets not closed, urgent first, with "assigned to you … ago"; "All tickets" shows the full list, read only.
- **Meters page**: the issue column shows the ticket number; the meter panel has "Open a technical ticket" (`OpenTicketDialog.tsx`) when the meter has no open ticket, and a link to the ticket when it has one ("Close issue" is hidden then). `/tickets?open=id` opens a ticket.

## Notes
- No real engineer account exists yet: the admin makes one (role `engineer`) before tickets can be assigned.
- Tested live 2026-12-12 with a temporary control account and two temporary engineers; test data deleted, counter reset.
