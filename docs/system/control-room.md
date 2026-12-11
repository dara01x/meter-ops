# Control room: the Meters page (phase 23, built 2026-12-12)

One row per accepted meter with its four statuses: **accepted in review · HEXING · communication · technical issue**.
The control room marks communication by hand or uploads the communication report, and opens / closes technical issues.
Design copy: `docs/artifacts/phase-23-control-room.html`.

## Database (migration `20261212120000_control_room`, additive; installations and the mini form untouched)
- `meter_comm_reports` (each uploaded report: file name, who, when, row count, communicating / not / ignored, `columns` = the column choice, `client_id` unique, undo by/at/reason).
- `meter_comm_checks` (one check of one meter: communicating yes/no, `seen_at` = last time seen by the system, `report_id` (null = by hand), note, `raw` row, who, when, `client_id` unique; one check per meter per report).
- `meter_issues` (reason no_comm / wrong_reading / damaged / wiring / broken_seal / other, note ("other" needs one), opened by/at, closed by/at/note, `client_id`). One open issue per meter.
- Read: control, admin, office, engineer, manager. No direct writes; nothing deleted.
- A meter's communication = its latest check not in an undone report (`private.meter_comm_live()`). HEXING state = not_sent / in_file / registered / refused (`private.meter_hexing_live()`).
- `control_meters()` (all accepted meters with the four statuses), `control_meter_history(id)` (review, file, result, comm, issue open/close, with undone marks).
- Control and admin only: `mark_meter_comm(id, comm, note, client)`, `open_meter_issue(id, reason, note, client)`, `close_meter_issue(issue, note)` (note required), `preview_comm_report(rows)` (nothing saved; counts + started / stopped + numbers not found), `save_comm_report(name, client, columns, rows)` (refuses a file with none of our meters), `undo_comm_report(id, reason)` (meters go back to their earlier check).

## Screens (`src/pages/meters/`, data `src/data/control.ts`)
- `MetersPage.tsx`: five count cards that filter (accepted, registered, communicating, not communicating, open issues), filters team / feeder / HEXING / communication / issue, search; table on the computer, cards on the phone; "show more" by 200. Buttons (control, admin): Reports (n), Upload communication report.
- `MeterPanel.tsx`: four status boxes, Update (communicating, not communicating with an optional note; record / close an issue), history timeline with names.
- `IssueDialog.tsx` (reason + note), `CommReportDialog.tsx` (same two steps as HEXING's result: pick the meter / status / last-seen columns and which values mean "communicating", then the server's check, then save; the choice is kept for next time), `ReportsDialog.tsx` (reports with undo + reason).
- `metersModel.ts`: filters, counts, column guessing, last-seen time parsing (Iraq time, day first, Excel day numbers) + tests.
- Menu: control room, engineer (read only), admin, manager.

## Notes
- The real communication report layout is unknown; columns are picked by the control room until a real file arrives.
- Tested live 2026-12-12 with a temporary control account (hand marks, issue open/close, xlsx report with one unknown number, undo with reason, English, phone); test data deleted, counts checked.
