# HEXING file (phase 21, built 2026-12-11) and HEXING's result (phase 22, built 2026-12-12)

The control room gathers accepted meters into a numbered Excel file (HX-0001…), uploads it to HEXING by hand, and every
file stays on record. HEXING gives back a result file; the control room uploads it here, and refused meters come back to
be sent again. Design copies: `docs/artifacts/phase-21-hexing-export.html`, `docs/artifacts/phase-22-hexing-import.html`.

## Database (migration `20261211230000_hexing_export`, additive; installations and the mini form untouched)
- `hexing_files` (code HX-0001 from `private.hexing_file_seq`, made_by, made_at, meter_count, status waiting / cancelled / done, cancel by/at/reason, `client_id` unique) and `hexing_file_meters` (file, installation, `row` jsonb = the Excel row as sent). Read: control, admin, office, engineer, manager. No direct writes; nothing deleted.
- `private.hexing_row(i)` builds the row (stable keys: meter_no, meter_type, account_no, customer_name, area, feeder, transformer, latitude, longitude, install_date (Iraq day), installation_no, old_meter_no, old_reading, new_reading). `hexing_same(sent, now)` compares only the keys that were sent.
- **Ready** (`hexing_ready()`, control/admin): status approved (encroachment meters too, since 2026-12-12), and not in a file still in force, or changed since the last one (`changed_from` = that file's code).
- `make_hexing_file(ids, client)`: control/admin; checks again (still ready, meter number present, none repeated), one file at a time (advisory lock); same client id → same file. `cancel_hexing_file(id, reason)`: reason required, only while waiting; meters go back to Ready. `hexing_files_list()` (with `changed` count) and `hexing_file(id)` (meters with state same / changed / not_accepted).
- Encroachment meters are included since 2026-12-12 (Dara); until then they were left out. Some have no account number.

## Database, phase 22 (migration `20261212090000_hexing_result`, additive)
- `hexing_imports` (file name, who, when, row count, registered / refused / same / ignored, `columns` = the column choice, `client_id` unique, undo by/at/reason) and `hexing_results` (import, file, installation, registered / refused, HEXING's message, `raw` row). Read: control, admin, office, engineer, manager. No direct writes; nothing deleted.
- `private.hexing_live_results()`: per file and meter, the latest result of an upload not undone.
- Matching (`private.hexing_match`): by meter number against the **newest file still in force** (ties by code). State new / same (already saved with that result) / not_found (ignored, not saved).
- `preview_hexing_result(rows)` (nothing saved), `save_hexing_result(name, client, columns, rows)` (same client id → same upload; refuses "Nothing new…"; one result per meter, last row wins), `undo_hexing_result(id, reason)`. Rows = `[{m, ok, msg, raw}]` read in the browser; 20,000 at most. Control and admin only.
- File status: done when every meter has a live result, back to waiting after an undo. A file with a result cannot be cancelled.
- Ready (`hexing_ready`) now also lists meters refused in their latest file (`refused_from`, `refused_msg`). `hexing_files_list` adds `registered`, `refused`; `hexing_file(id)` adds each meter's `result`, `message` and the `imports` list.

## Screens
- `src/pages/hexing/` (HexingPage: tabs Ready / Files; Ready = table with ticks (all ticked), filters accepted date / team / type / search, bar "Make HEXING file (n)"; MakeDialog: counts per team, checks, file name, columns; FilePanel: teams, changed meters, meter list, Download again, Cancel with reason; `hexingModel.ts` = filters and checks). Data: `src/data/hexing.ts` (`HEXING_COLUMNS` = key → English heading: **change here when HEXING's template arrives**).
- `src/lib/xlsx.ts`: our own small .xlsx writer (stored zip, inline strings; meter numbers stay text). Sheets "Meters" and "About". Download again gives the same bytes.
- Phase 22: "Upload HEXING's result" button (control/admin) → `UploadDialog.tsx`: step 1 match the columns (first rows shown, meter / result / reason columns, which values mean registered, or "no result column: every row registered / refused"); skipped when last upload's choice fits the file. Step 2 the server's check (registered, refused and why, not in our files), then save. `src/lib/readSheet.ts` reads .xlsx (first sheet, deflate via the browser's `DecompressionStream`) and .csv (comma / semicolon / tab, UTF-8 or Arabic Windows); old .xls is refused with a hint. Column guessing and row building: `hexingModel.ts`.
- Files list: Result column and "Partly answered" pill. FilePanel: registered / refused / no result counts, each meter's result and reason, "Results uploaded" with undo (reason). Ready: red tag "Refused by HEXING in HX-…: reason".
- Menu: control room and admin.

## Leave out (client edit 2026-12-20, migration `20261220100000_hexing_leave_out`)
- `hexing_left_out` (installation, reason 3-500, left_by/at, back_by/at; one open row per meter; deleted with the installation). Read: control, admin, office, engineer, manager. `private.hexing_ready_rows()` skips open rows, so a left-out meter goes into no file.
- `hexing_leave_out(ids, reason)` (control/admin; only meters in Ready now, else "no longer ready"), `hexing_bring_back(id)`, `hexing_left_out_list()`.
- Screen: Ready bar "Leave out (n)" for the ticked meters → `LeaveOutDialog.tsx` (reason; a warning when more than 10 are ticked); tab "Left out" (reason, who, when, "Bring back"). Tested in a rolled-back transaction (leave out 2 → Ready 408→406, again refused, short reason refused, bring back → 407, file with a left-out meter refused, reviewer refused, supervisor reads nothing) and on screen with demo-control.
- The client's test meters INS-0412 and INS-0413 (made with the demo accounts) can be left out this way; they cannot be deleted because they were in (cancelled) HEXING files.

## Notes
- Tested live 2026-12-11 with a temporary control account (made, downloaded, opened with openpyxl, downloaded again = same bytes, cancelled); test file deleted, counter reset to HX-0001.
- Phase 22 tested live 2026-12-12 (temporary control account: xlsx with numeric meter cells, csv, partial then done, same file again = nothing new, undo with reason); test data deleted, counters reset.
- Waiting for: HEXING's import template and a real result file from the company (export columns are our best guess; result columns are picked by the control room).
