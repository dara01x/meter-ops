# HEXING file (phase 21, built 2026-12-11)

The control room gathers accepted meters into a numbered Excel file (HX-0001…), uploads it to HEXING by hand, and every
file stays on record. Design copy: `docs/artifacts/phase-21-hexing-export.html`. Importing HEXING's result is phase 22.

## Database (migration `20261211230000_hexing_export`, additive; installations and the mini form untouched)
- `hexing_files` (code HX-0001 from `private.hexing_file_seq`, made_by, made_at, meter_count, status waiting / cancelled / done, cancel by/at/reason, `client_id` unique) and `hexing_file_meters` (file, installation, `row` jsonb = the Excel row as sent). Read: control, admin, office, engineer, manager. No direct writes; nothing deleted.
- `private.hexing_row(i)` builds the row (stable keys: meter_no, meter_type, account_no, customer_name, area, feeder, transformer, latitude, longitude, install_date (Iraq day), installation_no, old_meter_no, old_reading, new_reading). `hexing_same(sent, now)` compares only the keys that were sent.
- **Ready** (`hexing_ready()`, control/admin): status approved, not encroachment, and not in a file still in force, or changed since the last one (`changed_from` = that file's code).
- `make_hexing_file(ids, client)`: control/admin; checks again (still ready, meter number present, none repeated), one file at a time (advisory lock); same client id → same file. `cancel_hexing_file(id, reason)`: reason required, only while waiting; meters go back to Ready. `hexing_files_list()` (with `changed` count) and `hexing_file(id)` (meters with state same / changed / not_accepted).
- Encroachment meters are left out (no account number) until the company says how HEXING registers them.

## Screens
- `src/pages/hexing/` (HexingPage: tabs Ready / Files; Ready = table with ticks (all ticked), filters accepted date / team / type / search, bar "Make HEXING file (n)"; MakeDialog: counts per team, checks, file name, columns; FilePanel: teams, changed meters, meter list, Download again, Cancel with reason; `hexingModel.ts` = filters and checks). Data: `src/data/hexing.ts` (`HEXING_COLUMNS` = key → English heading: **change here when HEXING's template arrives**).
- `src/lib/xlsx.ts`: our own small .xlsx writer (stored zip, inline strings; meter numbers stay text). Sheets "Meters" and "About". Download again gives the same bytes.
- Menu: control room and admin.

## Notes
- Tested live 2026-12-11 with a temporary control account (made, downloaded, opened with openpyxl, downloaded again = same bytes, cancelled); test file deleted, counter reset to HX-0001.
- Waiting for: HEXING's import template from the company (columns are our best guess).
