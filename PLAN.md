# PLAN — the build plan and the architecture we are moving towards

**Purpose:** any agent opening this repository should be able to read this file and know *what we are building, how it is
structured, what is done, what is next, and which instructions Dara gave.* It is updated **every time** we add an
instruction, a build, a table, a screen or any new part, in the same step. Order of reading: `CLAUDE.md`, `MEMORY.md`, `PLAN.md`, `REFINING-AND-IMPROVING.md`.

Status words: **planned** (idea, not agreed) · **agreed** (Dara agreed, not built) · **building** · **done** (works on the live link) · **changed** (was done, now different: say how).
Everything below marked *planned* is a proposal until Dara agrees; when he does, change it to *agreed* and write the date.

---

## 1. Current position
*(Replace at the end of every step.)*
- **Phase:** 0, not started. Waiting for Dara's instructions for Phase 0.
- **Done so far:** repository, skills, `CLAUDE.md`, `MEMORY.md`, `PLAN.md`, brand files (`docs/brand.md`, `public/brand/`). The mini field form (other repo) is live.
- **Next:** project skeleton (Vite + React + TypeScript + Tailwind), Supabase link, Vercel deploy, Arabic/English, base layout, sign-in.
- **Blocked / waiting:** the client's network data (feeders, transformers, houses per transformer) for Phase 1.

## 2. Architecture (planned)
```
Phone (PWA, field supervisors)  ─┐
Computer (planner, office, control room,  ├─►  Vite + React + TypeScript app (Vercel)  ─►  Supabase
 engineers, managers, admin)     ─┘          one app, one login, menus by role          Postgres + PostGIS, Auth, Storage, RLS
```
- **One web app, one sign-in.** The menu and the pages a person sees depend on their role. The field screens are phone-first; the office screens computer-first.
- **The database is the truth.** Checks, flags and reports are done in the database (constraints, SQL functions, views), not trusted from the screen.
- **Offline only where promised:** the field app keeps an *outbox* on the phone (IndexedDB) and sends when internet returns; ids are made on the phone so a resend never duplicates.
- **Map:** PostGIS in the database; a web map library on screen (to be chosen in Phase 1; must work with the client's data, free tiles or the client's own).
- **HEXING:** Excel files only (export approved meters, import HEXING's result). No API.
- **Language:** Arabic first, right to left, English switch. Colours, logo and fonts from `docs/brand.md`.

## 3. Folder structure (planned)
```
meter-ops/
  CLAUDE.md  MEMORY.md  PLAN.md      the three agent files
  docs/                               brand.md, design notes, client documents (no secrets, no prices)
  public/brand/                       the client's logo files
  public/                             PWA manifest, icons
  supabase/migrations/                every database change as a SQL file, in order
  supabase/tests/                     role/security checks for the database
  src/
    main.tsx  App.tsx  routes.tsx     start, shell, routes by role
    components/ui/                    buttons, inputs, tables, dialogs: the shared look
    components/layout/                header, sidebar, bottom bar (phone)
    data/                             ALL Supabase calls (screens never call Supabase directly)
    features/
      auth/        sign-in, sign-up, session, role guard
      admin/       users and roles, teams, lists
      network/     substations, feeders, transformers, houses, map
      planning/    tasks and assignment (planner)
      field/       the supervisor's app: today's tasks, Start/Stop, form, scan, photos, outbox
      review/      office review and automatic checks
      hexing/      Excel export and import, HEXING status
      control-room/ four statuses, outdated marking, map of all meters
      tickets/     technical tickets and history
      dashboards/  management dashboards, Excel export
      stock/       meter stock movements
    lib/           supabase client, i18n, dates (Iraq time), numbers (Arabic digits), excel helpers
    i18n/          ar.json, en.json
    offline/       outbox, sync, service worker
  tailwind.config                     the brand colours and fonts, by name
```

## 4. Roles (agreed in the contract; permissions planned)
| Role | Does | Sees |
|---|---|---|
| planner | makes and assigns daily tasks | tasks, teams, network, progress |
| field supervisor | does the task in the field | own tasks and own records |
| office reviewer | reviews records, accepts or returns | all records, photos |
| control room | HEXING registration, communication status | all meters and their four statuses |
| technical engineer | repairs, tickets | tickets, meters with a problem |
| manager | follows the work | dashboards, reports (read only) |
| administrator | users, roles, lists | everything |
Page-by-page access (a person with some pages only) is **not planned**; start with roles.

## 5. Data model (planned; finalize in Phase 1, then write down the real tables here)
Existing and live (mini form): `profiles`, `lookup_options`, `installations`, storage bucket `installation-photos`.
Planned for the full app:
- **Network:** `substations`, `feeders`, `transformers`, `service_points` (house / consumer account with location).
- **Work:** `teams`, `tasks` (date, team, supervisor, area, feeder, transformers, task type, target, priority, status), `installations` (extended: links to task, transformer, service point, meter).
- **Meters:** `meters` (serial, type) with **four separate statuses** (approved, registered in HEXING, communicating, technical issue) and `status_updated_at`; `meter_status_history` (every change: who, when).
- **HEXING:** `hexing_batches` (an export and its import result).
- **Tickets:** `tickets`, `ticket_events` (assigned, started, repaired, checked, closed, reopened).
- **Stock:** `stock_movements` (warehouse in, issued, installed, returned, damaged): movements, never one overwritten number.
- **Control:** `audit_log` (important changes: who, when, before, after).
Rules: every table has Row Level Security; public API access off, grants on purpose; functions that are not meant for the API live in schema `private`; run the security advisor after each change.

## 6. Phases and steps
Dates are from the contract. Tick a step only when it works on the live link.
### Phase 0 · Setup (1-2 Dec) — planned
- [ ] Skeleton: Vite + React + TypeScript + Tailwind, brand theme in Tailwind
- [ ] Supabase client and environment settings (public URL and key only in the app)
- [ ] Vercel project for this repository, deploy on push to `main`
- [ ] Arabic / English switch, right to left, IBM Plex fonts
- [ ] Layout: header, sidebar (computer), bottom bar (phone), the client's logo
- [ ] Sign-in page and role guard (reusing the live Supabase users)
- [ ] Commands filled in `CLAUDE.md`
### Phase 1 · Foundation (by 7 Dec) — planned
- [ ] Roles and admin page for users
- [ ] Network tables and import of the client's data
- [ ] Base map
### Phase 2 · Planning and field app (by 21 Dec) — planned
- [ ] Task planning; field app with offline outbox; move the mini form's records in
### Phase 3 · Review, HEXING, control room (by 28 Dec) — planned
- [ ] Office review and automatic checks; HEXING Excel export/import; four statuses and map
### Phase 4 · Tickets, dashboards, stock (by 1 Jan) — planned
- [ ] Tickets; dashboards with Excel export; stock; final testing
### Handover (1-7 Jan) — planned
- [ ] Client tests and accepts; supervisors move over; accounts transferred to the client

## 7. Instructions from Dara
*(Word for word, with the date, newest first. They stay in force until Dara withdraws them. Follow them before starting the phase they belong to.)*
- 2026-12-01 · **How to cut the phases (Dara):** "I don't want you to, for example, type phase one, and in phase one, it includes all the building and all the infrastructure of the system. And then in phase two, you just design. I don't want that. In that, the result would be really bad. What I want you to do actually is make it a lot of phases if you need, or a lot of structure. In each one, we do a medium kind of step. So let's say, for example, phase one, we built the login page or the workflow of the login page, or how does it work? ... before you build it, I want an artifact of the workflow or the design of how would that phase be. So I can check it first, approve it, or do any edits I want, then you will build it. And all of this will be in the files that we talked about earlier and in this chat. Please ask any question to first clarify first, and then we start."
  *Meaning:* many small phases, each one a medium-sized working slice (design + build of one thing, e.g. the sign-in); **for every phase: first an artifact of its workflow/design, Dara checks and approves or edits it, only then build.** Not big phases with all the building first and design later. Dara's questions to clarify were asked first (see build log).

## 8. Build log
*(One line for every instruction followed, thing built, table created, screen added or structure changed. Newest first. This is how another agent sees the path.)*
- 2026-12-01 · Dara asked for many small phases, each with an artifact (workflow/design) approved before building. Clarifying questions asked; PLAN section 6 will be rewritten as small slices once he answers.
- 2026-12-01 · Added `REFINING-AND-IMPROVING.md` (Dara's corrections and how to do better), seeded with this project's corrections so far.
- 2026-12-01 · Added `PLAN.md` (this file, first called STEPS, renamed the same day), `MEMORY.md`, `CLAUDE.md`, brand files, skills. No app code yet.
