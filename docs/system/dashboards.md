# Dashboards 1 (phase 28, built 2026-12-12)

Two read-only views for the manager, planner and admin: **Overview** and **Field work**, with an Excel export.
Design copy: `docs/artifacts/phase-28-dashboards.html`. **Nothing is written**; `installations` and the mini form are only read.

## Database (migration `20261213000000_dashboards`, additive, read only)
- `private.dash_guard(from, to)`: admin, manager or planner only; refuses from > to.
- `private.dash_rows(from, to, team)`: one row per installation in the period (Iraq day, minute of day, typed feeder or "—",
  review status, HEXING status, communication, open issue, ever returned). Closed to everyone.
- `dash_overview(from, to, team)` → json: `cards` (installed, accepted, waiting + oldest, returned now, sent to HEXING,
  registered, refused, communicating, not communicating, outdated, open issues, open / urgent tickets, previous period,
  installed all time, customers, outdated limit), `daily`, `feeders`, `attention` (waiting long, refused, not communicating,
  outdated, tickets, urgent tickets, damaged).
- `dash_field(from, to, team)` → json: `all` (installed, work days, accepted, returned, waiting, teams, technicians, first / last
  install time average, gap, target), `teams`, `team_days`, `reasons` (return reasons, "none" when not given), `techs`.
  Targets come from tasks (none yet, so the target column is hidden). The % is `done` ÷ `target`: `done` = meters installed
  on those same tasks (`installations.work_task`), not all meters (migration `20261213100000_dash_target_on_tasks`, found in phase 30:
  one task of 2 showed 14150%). Excel Teams sheet has a "Done on tasks" column.

## Screens (`src/pages/dashboards/`, data `src/data/dash.ts`)
- **Dashboards page** (menu: manager first, planner after Tasks, admin after Home). Tabs Overview / Field work; period chips
  (today, 7 days, 30 days, all, from–to) and a team filter; tab and period kept in the browser. Refreshes every 60 s.
- **Overview**: 6 cards (with the previous period), the meter's journey (installed → accepted → sent → registered →
  communicating), needs attention (links only to pages the role has), daily chart, network progress, feeders table.
- **Field work**: 6 cards (per day, return rate, technicians, teams, working hours), teams table with total, team daily
  chart, return reasons, technicians table (only records that carry a technician name).
- **Export Excel**: 7 sheets (summary, daily, teams, technicians, feeders, returns, needs attention) in the screen's language.
- `dashModel.ts` + tests: periods, buckets (daily up to 45 days, then weekly), percents, reason labels, workbook.

# Dashboards 2 (phase 29, built 2026-12-12)

Three more read-only tabs. Design copy: `docs/artifacts/phase-29-dashboards-2.html`. Nothing is written.

## Database (migration `20261213020000_dashboards_2`, additive, read only)
- `private.dash_guard_ops(from, to)`: admin, manager, planner and control room.
- `dash_map(from, to, team)` (admin, manager, planner): `cards` (meters, no GPS, transformers used / all, customers, started
  customers / meters, weak GPS > 50 m, outside > 1 km), `points` as arrays, coverage `cells` (~250 m squares: customers and
  meters), `transformers` (customers near, meters). Each meter and customer is matched to the **nearest transformer by
  position** (the file's link is wrong, question 9), through a grid equi-join (168 ms for all).
- `dash_monitor(from, to, team)` (+ control room): cards, time per step (review, to file, to registration, to first
  communication; average and slowest 10 %), what waits at each step by age, daily communication, feeders, refusal reasons.
- `dash_tech(from, to, team)` (+ control room): ticket cards, daily, time per stage, engineers, reasons, open tickets.

## Screens
- Tabs **Map and distribution**, **Meter monitoring**, **Technical work**; only the open tab is loaded. The control room sees
  only the last two (Dashboards added to its menu).
- Map (MapLibre, loaded only on this tab): points by status or team, coverage squares, transformers; click a meter for its card
  and "Open in Meters" (`/meters?open=<id>`). It fits to meters within 1 km of a transformer, so a wrong GPS does not zoom out.
  Nearest-transformer table and position quality.
- Excel export adds 6 sheets: transformers, positions, steps, waiting, communication, tickets (the control room gets only its own).

## Not yet
- Targets once tasks are used. Phase 30: final testing.
