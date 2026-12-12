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
  Targets come from tasks (none yet, so the target column is hidden).

## Screens (`src/pages/dashboards/`, data `src/data/dash.ts`)
- **Dashboards page** (menu: manager first, planner after Tasks, admin after Home). Tabs Overview / Field work; period chips
  (today, 7 days, 30 days, all, from–to) and a team filter; tab and period kept in the browser. Refreshes every 60 s.
- **Overview**: 6 cards (with the previous period), the meter's journey (installed → accepted → sent → registered →
  communicating), needs attention (links only to pages the role has), daily chart, network progress, feeders table.
- **Field work**: 6 cards (per day, return rate, technicians, teams, working hours), teams table with total, team daily
  chart, return reasons, technicians table (only records that carry a technician name).
- **Export Excel**: 7 sheets (summary, daily, teams, technicians, feeders, returns, needs attention) in the screen's language.
- `dashModel.ts` + tests: periods, buckets (daily up to 45 days, then weekly), percents, reason labels, workbook.

## Not yet
- Phase 29: GIS and distribution, meter monitoring, technical operations. Targets once tasks are used.
