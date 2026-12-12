# Meter stock (phase 27, built 2026-12-12)

Each smart meter is followed by its number: received into the warehouse, issued to a team, installed (read from the
installation records), returned, or recorded as damaged. Design copy: `docs/artifacts/phase-27-meter-stock.html`.
**Nothing changes in `installations` or the mini form**; they are only read.

## Database (migration `20261212240000_meter_stock`, additive)
- `stock_meters` (serial 5-20 digits, status warehouse / team / damaged / void, team, `removed_installation`), `stock_batches`
  (SM-0001…, kind receive / issue / return / damage, team, note, count, by, at, client id, undo by/at/reason), `stock_moves`
  (one row per meter per movement, from → to, undo rows). Counter `private.stock_batch_seq`. Nothing is deleted.
- **Installed is not stored:** a meter is installed while an installation carries its number (newest record, any review
  state) and it was not returned from that house. A return of an installed meter keeps `removed_installation`.
- Read: admin, planner, manager, office, control. Changes only through functions, admin and planner only:
  - `stock_check(kind, team, serials)`: one row per distinct number, ok or why (bad_number, exists, not_found, installed,
    not_in_warehouse, not_with_team, damaged).
  - `stock_move(kind, team, serials, note, client)`: saves only the numbers that pass; return and damage need a reason; issue
    needs an active team; 3,000 numbers at most; same client id = same movement.
  - `undo_stock_batch(batch, reason)`: back to where the meters were; refused if a meter moved since (in a movement not undone),
    or if a meter of an issue is installed now. A receipt undone makes its meters `void` (hidden; can be received again).
  - `stock_list()` (meters in the records + installed meters with no record), `stock_history(serial)`, `stock_teams()`.

## Screens (`src/pages/stock/`, data `src/data/stock.ts`)
- **Stock page** (menu: admin, planner, manager, office, control). Admin and planner see "New movement" and "Undo"; the others read.
- Six cards (in the warehouse, with teams, installed, damaged, returned this month, installed with no record); a card filters.
- **Meters**: filters status / team (the installing team for installed meters) / search (number, INS, customer; Arabic digits),
  a scan button to find a meter by its barcode, 200 rows at a time, Excel export. A meter opens its panel: status, team,
  installation (link to the Meters page), issued to, full history.
- **By team**: issued, installed, with them now, returned, damaged, total; **Needs attention** (follow-up only): installed by
  another team than the one it was issued to, installed with no stock record, with a team more than 10 days.
- **Movements**: newest first, filter by kind, export a movement's meters, undo with a reason.
- **New movement** dialog (full screen on a phone): kind, team (issue), numbers typed / pasted / ranges "from - to" (same
  length) / scanned one after another / from an Excel or CSV file (the column with the most numbers), checked 0.5 s after each
  change; save moves only the ready ones and keeps the others in the box. Database refusals are shown in the user's language.
- `stockModel.ts` + tests: parsing, sheet column, counts, filters, attention, refusal words.

## Not yet
- The company's starting list of meters (to load once, like the network). Until then almost every installed meter shows as
  "installed, no record".
- Spare parts, old meters removed from houses, sending damaged meters back to the supplier, a "my team's meters" screen.
