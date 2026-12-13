# Control room: the Meters page (phases 23 and 24, built 2026-12-12)

One row per accepted meter with its four statuses: **accepted in review · HEXING · communication · technical issue**.
The control room marks communication by hand or uploads the communication report, and opens / closes technical issues.
Design copies: `docs/artifacts/phase-23-control-room.html`, `docs/artifacts/phase-24-control-room-map.html`.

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

## Phase 24: last update, outdated, map (migration `20261212150000_control_outdated`)
- `control_settings` (one row: `outdated_days`, 3 to start, 1-60; changed_by/at) and `control_setting_changes` (old → new, who, when). Read: the same five roles. Changed only by `set_outdated_days(days)` (control, admin; the same number changes nothing).
- `control_meters()` was dropped and made again with two more columns: `updated_at` = newest of accepted, HEXING file/result, communication check, issue opened/closed; `outdated` = registered in HEXING and the last communication check (or the registration if never checked) older than the limit. Worked out on every read, so it is never late.
- Screens: sixth card "Outdated" (a filter), "Last update" column ("3 days ago", full time on hover) with the gold "Outdated" tag, sort by newest / oldest update, button "Outdated after N days" → `LimitDialog.tsx` (number, how many meters it would mark, change log; read only for other roles). Meter panel: last update line and why it is outdated.
- Table / Map switch (kept per device). `MetersMap.tsx` loads with the map library only when opened; the same filters and cards apply; colour by communication, HEXING or technical issue; outdated = gold ring; streets or satellite (the Map page's base maps); meters with no usable GPS are counted in the legend; tapping a point opens the meter panel.
- The map zooms to the group of meters shown (`fitBox` in `metersModel.ts`): points more than 3 km from the middle (bad GPS) are left out of the zoom only, unless that is half of them (2026-12-13, found in phase 30).

## Notes
- The real communication report layout is unknown; columns are picked by the control room until a real file arrives.
- Tested live 2026-12-12 with a temporary control account (hand marks, issue open/close, xlsx report with one unknown number, undo with reason, English, phone); test data deleted, counts checked.
- Phase 24 tested live 2026-12-12 (back-dated test file and checks: 3 outdated, limit 7 → 2, back to 3; sort; map in both colours; English, phone); test data and the temporary account deleted, the limit back to 3 with no log.
