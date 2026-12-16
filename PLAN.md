# PLAN — the build plan and the architecture we are moving towards

**Purpose:** any agent opening this repository should be able to read this file and know *what we are building, how it is
structured, what is done, what is next, and which instructions Dara gave.* It is updated **every time** we add an
instruction, a build, a table, a screen or any new part, in the same step. Order of reading: `CLAUDE.md`, `MEMORY.md`, `PLAN.md`, `REFINING-AND-IMPROVING.md`.

Status words: **planned** (idea, not agreed) · **agreed** (Dara agreed, not built) · **building** · **done** (works on the live link) · **changed** (was done, now different: say how).
Everything below marked *planned* is a proposal until Dara agrees; when he does, change it to *agreed* and write the date.

---

## 1. Current position
*(Replace at the end of every step.)*
- **Phase:** 1-11, 13, 14, 16 and 18-29 done (17 skipped) (15 folded into 14). 12 on hold (engineer's question 9). 30 planned.
- **Side work done:** mini form client edits, last one **encroachment payments** (2026-12-11: database + screens live; a `temp payment manager` account with the `payments` role exists).
- **2026-12-12:** encroachment records now go to Omed for review (no payment parts) and into HEXING files once accepted.
- **Next:** phase 30 (12 on hold; 17 skipped).
- **Waiting on others:** the engineer's 9 answers (question 9 decides phase 12 and how customers link to transformers).
- **2026-12-11:** project moved to a new Claude account; start with `docs/HANDOFF.md`.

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

## 3. Folder structure (built in phase 1 where marked; the rest planned)
```
meter-ops/
  CLAUDE.md  MEMORY.md  PLAN.md      the three agent files
  docs/                               brand.md, design notes, client documents (no secrets, no prices)
  public/brand/                       the client's logo files
  public/                             PWA manifest, icons
  supabase/migrations/                every database change as a SQL file, in order
  supabase/tests/                     role/security checks for the database
  scripts/dev/                        test helpers (temporary accounts, photo cleanup, Playwright examples)
  docs/artifacts/ + kit/              approved design pages + the kit to make new ones
  docs/HANDOFF.md                     start here (new agent / new account)
  src/
    main.tsx  App.tsx                 start, routes (/ → first page of the role, /:page)
    app/                              pages.ts (all pages + their phase), roles.ts (7 roles + menus, roleFromDb), hues.ts, session.tsx (signed-in person)
    pages/auth/                       SignInPage, Field
    pages/field/                      TodayPage, InstallBar (phase 11); FieldTask, WorkTimes (phase 13)
    pages/network/                    NetworkPage (phase 6), Browse (phase 7); pages/lists/TransformerCard
    pages/map/                        MapPage + parts (phase 8, MapLibre)
    pages/field/ (phase 14)           InstallForm, ScanDialog; src/lib/photo.ts, src/lib/barcode.ts
    pages/tasks/                      TasksPage (list · board · teams), TaskPanel, AssignPanel, TaskBits (phases 9-10)
    pages/lists/                      ListsPage, EditItem (phase 5)
    pages/users/                      UsersPage, EditPerson, RoleChip, Toast (phase 4); pages/AccountPage.tsx
    components/ui/                    buttons, inputs, tables, dialogs: the shared look
    components/layout/                AppShell, Sidebar, TopBar, PhoneHeader, BottomTabs, PreviewBar (phase 1 only)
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
    i18n/          strings.ts (Arabic + English), LanguageContext.tsx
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
Live database changes are SQL files in `supabase/migrations/` (the four of the mini form are there already, team code replaced by a placeholder) and are applied through the Supabase connector; the file names must match `list_migrations`.
Tasks (phases 9-10): `tasks` (+ supervisor, team, statuses), `task_transformers`, `task_events`, function `save_task`. Network (phase 6): `feeder_details`, `transformer_details`, `customers`, `network_loads`, `network_questions`, view `network_counts`. Field work (phase 13): `work_sessions` (start/stop time from the server, GPS + accuracy, break/finish; one open per supervisor; the task's status follows it). Existing and live (mini form): `lookup_options` (since phase 5: `active`, `feeder_id`, `updated_at`; history `list_changes`; view `list_usage`), `profiles` (7 roles since phase 3; `email`, `active`, `avatar_path` since phase 4), `profile_changes` (account history), `password_resets` (write-only, never stores a row), storage bucket `avatars`, `lookup_options`, `installations`, storage bucket `installation-photos`. Role check for rules: `private.has_role(...)`.
Map (phase 8): functions `network_map_version`, `network_map_points`, `map_installations`. Installation form (phase 14): installation columns `work_task`, `customer_id`, `feeder_id`, `transformer_id`, `new_serial_scanned`, `source` (mini/app), trigger `private.installation_check`, functions `form_task_transformers`, `form_customers_near`, `form_customers_find`, `form_precheck`. Encroachment payments (2026-12-11, mini form): role `payments`, `encroachment_plans`, installation columns `is_encroachment`, `customer_phone`, `payment_plan`, `first_receipt_no`, `encroachment_payments`, `encroachment_payment_log`, view `encroachment_accounts`, functions `record_encroachment_payment`, `cancel_encroachment_payment`. Full list of tables and rules: `docs/system/*.md`.
Planned for the full app:
- **Network:** `substations`, `feeders`, `transformers`, `service_points` (house / consumer account with location).
- **Work:** `teams`, `tasks` (date, team, supervisor, area, feeder, transformers, task type, target, priority, status), `installations` (extended: links to task, transformer, service point, meter).
- **Meters:** `meters` (serial, type) with **four separate statuses** (approved, registered in HEXING, communicating, technical issue) and `status_updated_at`; `meter_status_history` (every change: who, when).
- **HEXING:** `hexing_batches` (an export and its import result).
- **Tickets:** `tickets`, `ticket_events` (assigned, started, repaired, checked, closed, reopened).
- **Stock:** `stock_movements` (warehouse in, issued, installed, returned, damaged): movements, never one overwritten number.
- **Control:** `audit_log` (important changes: who, when, before, after).
Rules: every table has Row Level Security; public API access off, grants on purpose; functions that are not meant for the API live in schema `private`; run the security advisor after each change.

## 6. Phases (small slices, rewritten 2026-12-01 after Dara's instruction in section 7)
**Each phase is one working feature, from screen to database, small enough to review in one artifact.** Dara's choices (2026-12-01):
phase size = one feature screen to database; artifact = clickable screens + short workflow + a box "what is saved and who can see it";
order = the contract's order; shown as a page with a link where Dara leaves comments; Arabic first with an English switch; each approved
artifact is linked here with its date and Dara's edits.

**How every phase runs (do not skip a step):**
1. Ask Dara any needed questions (multiple choice, with the recommendation first).
2. Publish the artifact (screens + workflow + data box, Arabic first, brand from `docs/brand.md`). Put its link in the table below.
3. **Wait.** Dara comments or approves. Fix comments in the artifact until he approves. Record the date and his edits here.
4. Only then build it (screens, database with privacy rules, tests), push, check the live link, and run the security advisor.
5. Update `PLAN.md` (tick, build log, architecture), `CLAUDE.md`, `MEMORY.md` and `REFINING-AND-IMPROVING.md`.

Status: planned → artifact shown → approved → building → done. Dates are the contract's milestones; about one phase a day is needed to keep them.

### Block A · Foundation (milestone 7 Dec)
| # | Phase | What it delivers | Status | Artifact / approved |
|---|---|---|---|---|
| 1 | Skeleton and shell | Empty branded app live on its own link: logo, colours, fonts, Arabic/English switch, right to left, header, sidebar (computer), bottom bar (phone) | **done** | approved v3, then v4 modern redesign approved 2026-12-01 ("i love it") · https://claude.ai/artifact/UxSzKenxDjv3Up2Q983iHf ( 2026-12-01; copy in `docs/artifacts/phase-01-shell.html`; edits: English font Poppins, top bar less crowded). Choices: navy sidebar, bottom tab bar on phone, name «نظام العدادات الذكية» / Smart Meter Operations, Arabic first remembered per device |
| 2 | Sign-in | Sign-in and sign-up with the team code in the new app (same live users), sign out, stays signed in, wrong-password messages | **done** (approved 2026-12-01) | https://claude.ai/artifact/Jt9pPdwwwa882gGFRF3jLS (v2, 2026-12-01; copy in `docs/artifacts/phase-02-signin.html`; edits: field focus fits the rounded box; team list readable in dark mode). Choices: email + password, «Sign in / New account» tabs, team code for new accounts, no email reset (admin changes it), old roles shown as field supervisor / office reviewer / administrator until phase 3 |
| 3 | Roles and home screens | Each of the 7 roles gets its own menu and home screen; a person cannot open another role's pages | **done** (approved 2026-12-04) | https://claude.ai/artifact/JFeSxdpYMGnUg3knsYJ7oh (v1, 2026-12-02; copy in `docs/artifacts/phase-03-roles.html`). Includes the database change (7 roles allowed, `private.has_role`, Dara → admin) for approval |
| 4 | Admin: users | List users, change role and team, switch someone off | done (2026-12-04) | https://claude.ai/artifact/8NB8pUiHqLv557XCopJQof (v6, 2026-12-04; copy in `docs/artifacts/phase-04-users.html`; edits: My account rebuilt for phones, profile photo, Edit a person rebuilt for phones, figure boxes replaced by one small users count, no last sign-in column, no gold glow at the foot of the sidebar). Also: admin sets a new password, history of changes, *My account* page for everyone (profile photo, change own password) |
| 5 | Admin: lists | Teams, feeders and transformers lists the office can edit | done (2026-12-04) | https://claude.ai/artifact/PV2qwQmp5YVsUfKGTFpDaH (approved v2 design, 2026-12-04; copy in `docs/artifacts/phase-05-lists.html`; edits: phone design reorganized — grouped lists with section titles, compact tabs, + in the header, sheet in cards; a slim phone header (v3) was tried and dropped — Dara: "ignore that last edit"). Plan: tabs Teams · Feeders · Transformers; add, rename, hide/show, delete only if never used; transformer linked to its feeder; history; same `lookup_options` table (adds shown/hidden, feeder, updated time) + a history table; renaming a team moves its members |
| 6 | Network data: tables and import | Substations, feeders, transformers, houses (service points) tables; import the client's Excel/Google Earth data with a check report | **done (2026-12-08)**, loaded (2026-12-06: a company engineer sent `My Places.kmz`, East Baqubah: 36 feeders, 960 transformers, 32,287 customers, lines and poles; 7 questions for the engineer) | https://claude.ai/artifact/BBXHsDEtpYQjy1o1umQhse (v3, 2026-12-06, from the real file; v2, 2026-12-04; copy in `docs/artifacts/phase-06-network-import.html`). v1 had an import wizard for the admin; Dara: "i think we should import these data and make it ready for the company to use" → v2: **we load the data ourselves** (a checking/loading tool on our side), no import screen in the app. Network page: before the data (what we wait for) and after loading (counts, files loaded, notes waiting for the company). New tables with PostGIS points; loaded feeders/transformers also added to Lists |
| 7 | Network browse | Browse and search the network (substation to feeder to transformer to houses) | done (2026-12-09; tested live) | https://claude.ai/artifact/DhFsi6yNEsm6CSaoLcUbh7 (v1, 2026-12-08; copy in `docs/artifacts/phase-07-network-browse.html`). Plan: Network page gets Overview / Browse tabs; feeder cards with counts → a feeder's transformers table → a transformer's details + its customers (search, regular/encroachment filter, 50 at a time); one search box for transformers and customers (Arabic letters folded); address follows each step; no new tables (two count views); admin and planner |
| 8 | Base map | Map showing the network points, zoom and tap for details | done (2026-12-09) | https://claude.ai/artifact/8cyXtSabXTCwdsZWhDFcmb (v1, 2026-12-09; copy in `docs/artifacts/phase-08-map.html`). Built: MapLibre, streets + satellite, search, feeders, layers, cards, my location, shareable address, points kept on the device. The customer → transformer lines and counts of the design are left out (wrong link in the file, question 9). How it works: `docs/system/map.md` |

### Block B · Planning and field app (milestone 21 Dec)
| # | Phase | What it delivers | Status | Artifact / approved |
|---|---|---|---|---|
| 9 | Planner: create a task | Form and list: date, area, feeder, transformers, task type, target, priority | done (2026-12-05) | https://claude.ai/artifact/AemSW1qMfnJ56jXhBCRDBV (v1, 2026-12-04; copy in `docs/artifacts/phase-09-tasks.html`). Plan: Tasks page (week / today / tomorrow, search, a card per task), New task in three parts (when · where · what), feeder and transformers from Lists until the network data arrives, one task type (smart meter installation), priority normal/high/urgent, number T-0001…, edit and cancel with reason, history |
| 10 | Planner: assign and daily board | Assign team and supervisor; daily board with task statuses | done (2026-12-06) | https://claude.ai/artifact/PBx4FtFp8F3n6tTdszDLez (v4 = v2 design, 2026-12-05; copy in `docs/artifacts/phase-10-assign-board.html`; edits: v2 — "the design is not really profianlly organized" → one control row, uniform cards, Teams as a table, supervisors grouped by team; v3 calm style tried and reverted — Dara: "Revert back to the design before this"). Plan: Tasks page gets List · Board · By team views and a day picker; board columns Waiting · Assigned · In progress · Done with a small totals line and a team filter; Assign panel (team, then one of its supervisors with their load today); supervisors see only their own tasks; statuses in progress / done come from the field app later; fix of the phase 9 delete fault |
| 11 | Field: install and today's tasks | Phone install (PWA), sign in, list of today's tasks | done (2026-12-06) | https://claude.ai/artifact/UA2AUfegPnwuGDmGxnRUfa (v1, 2026-12-06; copy in `docs/artifacts/phase-11-field-today.html`). Plan: install bar + step guide (Android button / iPhone Share → Add to Home Screen), "Meters" icon and logo splash, Today's tasks (summary line, today's cards by priority, tomorrow), task details with the planner's note (Start work disabled until phase 13), no-tasks state, last list kept on the phone for no internet; no new tables |
| 12 | Field: task detail | Task with map and house list | on hold (needs the house data; Dara chose to skip to 13, 2026-12-06) | |
| 13 | Field: Start and Stop work | Buttons with automatic time and GPS | done (2026-12-06) | https://claude.ai/artifact/PupzAKK8Yu7Kq5v9QsSdvZ (v1, 2026-12-06; copy in `docs/artifacts/phase-13-start-stop.html`). Plan: Start work (time from the server + GPS and accuracy, permission asked once, start without location after 20 s marked "no location"), live working card with timer, Stop → Break (stays in progress) or Task finished (→ done), work times with map links and total, "working since" on the planner's board and history; new table of work sessions, one open session per supervisor; needs internet (offline in phase 16) |
| 14 | Field: installation form | All fields, checks, barcode scan | done (2026-12-10; photos of 15 folded in) | https://claude.ai/artifact/5einGGvbpf1LSo6Eg4aToQ (v1; copy in `docs/artifacts/phase-14-install-form.html`). How it works: `docs/system/field-app.md` |
| 15 | Field: photos | Camera, shrink, upload (old, new, final) | done inside phase 14 | |
| 16 | Field: offline outbox | Works without internet, sends by itself, never duplicates | **done 2026-12-11** (database + screens live; Background Sync not done) | v1, 2026-12-10, copy `docs/artifacts/phase-16-offline.html` (old account link https://claude.ai/artifact/EpJ9u9RUZMGU73ztC1wNa2). Plan: task, transformers and nearby customers kept on the phone; Start/Stop and installations with photos in an IndexedDB outbox, sent in order when online (on open, every 30 s, Background Sync on Android); phone-made ids, no doubles; refused records stay as "needs a fix" with the reason; DB: `captured_at`, phone time accepted for late work up to 3 days marked "sent late", `form_task_customers`. Mini form stays online-only |
| 17 | Move the mini form's records | Bring the existing records into the new database structure | **skipped 2026-12-11** (nothing to move: one shared table) | see `docs/decisions.md` |

### Block C · Review, HEXING, control room (milestone 28 Dec)
| # | Phase | What it delivers | Status | Artifact / approved |
|---|---|---|---|---|
| 18 | Office review: list and detail | Records list with filters; photos, map, details | **done 2026-12-11** | copy `docs/artifacts/phase-18-office-review.html`; how it works: `docs/system/review.md` |
| 19 | Automatic checks | Missing photo or duplicate serial blocked; far GPS or odd time warned | **done 2026-12-11** | copy `docs/artifacts/phase-18-office-review.html`; how it works: `docs/system/review.md` |
| 20 | Accept or return | Accept, or return with a reason; the supervisor sees it and fixes it | **done 2026-12-11** | copy `docs/artifacts/phase-18-office-review.html`; how it works: `docs/system/review.md` |
| 21 | HEXING export | Approved meters to Excel | **done 2026-12-11** | copy `docs/artifacts/phase-21-hexing-export.html`; how it works: `docs/system/hexing.md` |
| 22 | HEXING import | Import the result file and update each meter's HEXING status | **done 2026-12-12** | copy `docs/artifacts/phase-22-hexing-import.html`; how it works: `docs/system/hexing.md` |
| 23 | Control room: four statuses | Per-meter statuses (approved, registered, communicating, technical issue) with filters | done | 2026-12-12 |
| 24 | Control room: outdated and map | Last-updated time, outdated marking, map of all meters | done | 2026-12-12 |

### Block D · Tickets, dashboards, stock (milestone 1 Jan)
| # | Phase | What it delivers | Status | Artifact / approved |
|---|---|---|---|---|
| 25 | Tickets: create and assign | Open a ticket from a meter problem; assign an engineer | done | 2026-12-12 |
| 26 | Tickets: workflow and history | Statuses to Closed, reopen, full history | done | 2026-12-12 |
| 27 | Meter stock | Warehouse, installed, returned, damaged as movements | done | 2026-12-12 |
| 28 | Dashboards 1 | Executive overview and field operations, Excel export | done | 2026-12-12 |
| 29 | Dashboards 2 | GIS and distribution, meter monitoring, technical operations | done | 2026-12-12 |
| 30 | Final testing and polish | Every item of the contract works, Arabic and English checked, phone checked; pass / fail report + Arabic client checklist | design approved 2026-12-13 (https://claude.ai/artifact/JnjYFaZjXspbdGCqwbzoPF, copy `docs/artifacts/phase-30-final-testing.html`) | ✅ test run 2026-12-13; report https://claude.ai/artifact/LxM58XyBVcAm2LTn7hEX1D (`docs/artifacts/phase-30-report/`) |
| 31 | Mini form features into the app | Before the teams switch: typed seal numbers and the encroachment (تجاوز) switch in the install form; Payments screens for the payments officer (record payments, add phone); Omed's seals sheet (Excel), turn older records into encroachment, delete forever; typed values kept across tabs. The database parts already exist (shared), so mostly screens | ✅ built and live 2026-12-17 (4 parts; also the payments officer and viewer roles in the full app) | `docs/system/payments.md`, `review.md`, `field-app.md` |

### Side work · mini form changes asked by the client (outside the 30 phases)
| Change | Status | Design |
|---|---|---|
| Auto INS numbers, seal/coupon photos, viewer role, office edits, new look, Previous/Next | done (2026-12-06…09) | new look https://claude.ai/artifact/MrFLdJYPg1VDMrB72byBxn |
| Technician name, seal order, number keypads | done (2026-12-09) | none (small) |
| **Encroachment payments** (switch in the form, plan 1-3 instalments, first payment at installation, `payments` role and Payments tab, plan amounts in Lists) | done (2026-12-11) | copy `docs/artifacts/mini-encroachment-payments.html` (old account link https://claude.ai/artifact/9BsUXN6GzByyFcXM9T9C5e) |

### Handover (1-7 Jan)
Client tests and accepts; supervisors move over from the mini form; Supabase and Vercel accounts transferred to the client.

*Phases may be split or merged if Dara agrees; record the change in the build log. The detailed steps of a phase are written
in its artifact and in the build log, not here.*

## 7. Instructions from Dara
*(Word for word, with the date, newest first. They stay in force until Dara withdraws them. Follow them before starting the phase they belong to.)*
- 2026-12-11 · **New account:** "update all of the .md files to have full details about the project, how we structure it, where we are right now, what we did, and what we will do" → `docs/HANDOFF.md`.
- 2026-12-11 · **Encroachment (client's answers via Dara):** "If he pays full, he pays full. If he pays an installment, he pays the first installment, then the other one should be recorded in our systems so we can track it." · the 3-instalment rounding question: "Ignore that." · "we should assign a certain rule for one of our employee" · "the installation would not go to immediate review because he is not responsible for that part".
- 2026-12-09 · **Model and effort first:** "before you start, you tell me to change to Opus or change to Sonnet" and "when saying wich agent please tell me the effort as well".
- 2026-12-09 · **The map:** "The map is the most important part … make sure it's raelly good , fast and everything in it is the best".
- 2026-12-01 · **Few questions, artifact first (Dara):** "Okay, so I think everything is correct and we should start building the app now. But when I said start building, I don't want you to ask many questions before you make that. Like just build the face and show me an artifact and I will give you my notes in artifact. If there is something very important, then show me the questions."
  *Meaning:* for each phase, go straight to the artifact with sensible choices; Dara gives his notes as comments on it. Ask first only when something is very important (it changes what gets built or can't be undone).
- 2026-12-01 · **How to cut the phases (Dara):** "I don't want you to, for example, type phase one, and in phase one, it includes all the building and all the infrastructure of the system. And then in phase two, you just design. I don't want that. In that, the result would be really bad. What I want you to do actually is make it a lot of phases if you need, or a lot of structure. In each one, we do a medium kind of step. So let's say, for example, phase one, we built the login page or the workflow of the login page, or how does it work? ... before you build it, I want an artifact of the workflow or the design of how would that phase be. So I can check it first, approve it, or do any edits I want, then you will build it. And all of this will be in the files that we talked about earlier and in this chat. Please ask any question to first clarify first, and then we start."
  *Meaning:* many small phases, each one a medium-sized working slice (design + build of one thing, e.g. the sign-in); **for every phase: first an artifact of its workflow/design, Dara checks and approves or edits it, only then build.** Not big phases with all the building first and design later. Dara's questions to clarify were asked first (see build log).

## 8. Build log
*(One line for every instruction followed, thing built, table created, screen added or structure changed. Newest first. This is how another agent sees the path.)*
- 2026-12-17 · Phase 31 part 4 built ("Start part 4"): role `viewer` in the full app (menu Records + My account); the Records page is the review page read-only (`ReviewPage readOnly`: all records, filters, search, details, photos, history, Excel; no actions, no seals sheet). No database change. Tested live with a temporary viewer (computer and phone; Review page locked); account deleted. **Phase 31 complete.**
- 2026-12-17 · Phase 31 part 3 built ("Start part 3"): role `payments` in the full app (menu Payments + My account; admin menu also has Payments); Payments page (`src/pages/payments/PaymentsPage.tsx`, data `src/data/payments.ts`): counters all/still owe/late/paid, received and left, search, team and plan filters, Excel, a customer's instalments, history and photos; record the next instalment, cancel the last, edit the phone. Lists page: plan amounts box for the admin (`PlanAmounts.tsx`). No database change. Tested live with a temporary payments officer (computer and phone); test data deleted, counts back.
- 2026-12-17 · Phase 31 part 2 built ("Start part 2"): review panel shows both seal numbers ("from the photo" mark) and the encroachment phone; numbers in equal-width digit boxes (`EqNum`); Edit (`OfficeTools.tsx`; app records keep team/area/feeder/transformer from the task), make encroachment (`mark_encroachment`), delete forever (`delete_installation` + photo files), Excel of the records on screen and the seals sheet (right to left). No database change. Tested live with a temporary office account; test data deleted, counts back; "Clean up and push".
- 2026-12-17 · Phase 31 part 1 built: field form has the two seal numbers (required, 3-15 digits) and the encroachment switch (name, phone optional, plan 1/2/3 with schedule and amounts from `encroachment_plans`, "first payment received" required, receipt); the fix screen can correct seal numbers. Tested live with a temporary supervisor (normal + encroachment meter, payments made, fix of a seal number); test data deleted, counts back. Gap found: the app's `installation_check` asked an account of a hand-typed encroachment customer → migration `20261217000000_app_encroachment_no_account` (app records only), tested in a rolled-back transaction, "Clean up and push".
- 2026-12-16 · Phase 31 approved ("Approved with viewer"). Database checked: inserts, office edits, payments and viewer reading already allowed; one gap fixed in migration `20261216220000_resend_seal_numbers` (`resend_installation` accepts `seal_top_no`/`seal_bottom_no`, clears `seal_from_photo`), tested in a rolled-back transaction (Arabic digits, too short refused, other fields still locked); pushed ("Push to main"), applied, advisor clean.
- 2026-12-16 · Phase 31 design ("ok start"): https://claude.ai/artifact/65uMpyAS1rtbbBo6dZ7VRQ (9 screens: seal numbers and encroachment in the field form; Omed's Excel, seals sheet, convert, delete; payments page; viewer read-only records), waiting for approval.
- 2026-12-16 · Sidebar folds to icons ("Make the sidebar able to collapse"); build + 82 tests pass; checked in the browser (home, map, kept after reload).
- 2026-12-16 · Section cards: phase pill removed ("if not remove it from these cards"); build + 82 tests pass; checked in the browser.
- 2026-12-16 · Home: journey and "Your part" cards removed for all roles ("Remove these two fields for all users"); `RoleIntro.tsx` deleted; build + 82 tests pass; checked in the browser.
- 2026-12-16 · Teams moved from the Users page to the Lists page ("move it from the users page to the list page"): Teams tab removed, members picker added to the team panel (`TeamMembers.tsx`); screens only, build + 82 tests pass, checked in the browser with the demo admin.
- 2026-12-16 · **Admin adds users and teams** (design approved "Approved build it", + admin uploads employee photos): sign-up removed from the full app; migration `20261216200000_admin_add_users` (`admin_create_user`, admin photo upload policy) tested in a rolled-back transaction, pushed ("Push to main"), applied, tested live with a temporary account (added as engineer in Team 02, signed in, photo uploaded by the admin, same email refused), test data deleted, counts back, advisor clean; Users page People/Teams tabs, Add user, team editor, photo upload in Edit person; build + 82 tests pass; screens checked with the demo admin.
- 2026-12-13 · **Phase 30 test run** ("Start"): 7 temporary accounts walked the chain on the live app (task T-0001 → 2 meters, one offline → return, fix, accept → HX-0001 with a made-up result, undo → communication, issue, ticket TK-0001 fixed, closed, reopened → stock SM-0001…0004 with undo → dashboards and Excel); role menus and database refusals, signed-out access, advisor, speed, English, Arabic digits. All 10 items work. Fixed: meters map zoom (`fitBox`, 2 tests). Found, waiting for Dara: dashboard "% of target", 4 "coming soon" pages, old default rights for signed-out visitors, mini-form feeder spellings and bad GPS. Test data deleted, counters reset, counts back to the baseline.
- 2026-12-12 · Phase 29 (dashboards 2): design approved ("Phase 29 approved"); migration `20261213020000_dashboards_2` tested in a rolled-back transaction and pushed ("Push to main"), security advisor clean apart from the known warning; screens built ("Start"), tested live with temporary manager and control-room accounts (test data deleted, 262 installations), pushed ("Push to main").
- 2026-12-12 · **Phase 28 built and pushed** (Opus): design approved ("Phase 28 approved"); migration `dashboards` (read-only `dash_overview` and `dash_field`, admin / manager / planner; tested in a rolled-back transaction; pushed, applied, advisor clean); Dashboards page with Overview and Field work tabs, periods, team filter, charts, tables, Excel export with 7 sheets; `dashModel` + 7 tests; 98 strings (`db…`). Tested live with a temporary manager and planner (numbers match the database); test accounts deleted, 262 installations.
- 2026-12-12 · **Phase 25 built and pushed** (Opus): migration `tickets` (`tickets`, `ticket_events`, open / assign / list / history / engineers, `close_meter_issue` refuses an issue with an open ticket; tested in a rolled-back transaction; pushed, applied, advisor clean), `src/data/tickets.ts`, `src/pages/tickets/` (Tickets page, panel with assign / move and history, open-ticket window from the meter panel, engineer's "Mine"), `ticketsModel.ts` + tests, 70 strings (`tc…`; `tk…` is the Tasks page's), ticket number in the Meters issue column, Tickets in the control and admin menus. Tested live with a temporary control account and two temporary engineers; test data deleted, counter reset.
- 2026-12-12 · **Phase 27 built and pushed** (Opus): design approved ("Phase 27 approved"); migration `meter_stock` (stock meters, movements SM-0001…, check / move / undo, installed read from installations; tested in a rolled-back transaction; pushed, applied, advisor clean); Stock page with cards, meters, by team with "needs attention", movements with undo, new movement dialog (typed, pasted, ranges, scan, Excel), Excel export, phone layout; `stockModel` + 10 tests; ~130 strings (`sk…`). Tested live with a temporary planner and office account; test data deleted, counter reset.
- 2026-12-12 · **Phase 26 built and pushed** (Opus): migration `ticket_work` (work columns, `ticket-photos` bucket, start / repair / unrepair / send / check / reopen, move while in progress, list with communication now; tested in a rolled-back transaction; pushed, applied, advisor clean), TicketPanel engineer steps with photo upload, control room check, reopen, history photo counts, `span` / `ticketTimes` + tests, ~50 strings. Tested live with a temporary control account and two engineers; test data deleted, counter reset.
- 2026-12-12 · **Encroachment records to the reviewer** (Opus): mini form and Review page show them (payment plan hidden from `office`), migration `encroachment_to_hexing` puts accepted ones in HEXING files. Tested live (view only); pushed.
- 2026-12-12 · **Phase 24 built and pushed** (Opus): migration `control_outdated` (`control_settings` + `control_setting_changes`, `set_outdated_days`, `control_meters` remade with `updated_at` and `outdated`; tested in a rolled-back transaction; pushed, applied, advisor clean), Meters page: Outdated card and filter, Last update column, sort by update, `LimitDialog.tsx`, `MetersMap.tsx` (lazy, MapLibre, colour by status, gold ring), outdated reason in the panel. Fixed while testing: map box collapsed (MapLibre's `position: relative`), a zoom expression inside `case`. Tested live with a temporary control account; test data deleted, counts checked.
- 2026-12-12 · **Phase 23 built and pushed** (Opus): migration `control_room` (comm reports, comm checks, technical issues; tested in a rolled-back transaction; pushed, applied, advisor clean), `src/data/control.ts`, `src/pages/meters/` (Meters page, panel with history, issue dialog, communication report upload with column matching, reports with undo), `metersModel.ts` + tests, ~95 strings, menu for control / engineer / admin / manager. Tested live with a temporary control account; test data deleted, counts checked.
- 2026-12-12 · **Phase 22 built and pushed** (Opus): migration `hexing_result` (tested in a rolled-back transaction, one fix: newest file by code when two share a time; pushed, applied, advisor clean), `src/lib/readSheet.ts` (xlsx/csv reader, no library) + tests, column matching in `hexingModel.ts` + tests, `UploadDialog.tsx`, results and undo in `FilePanel.tsx`, refused tag in Ready, 55 strings. Tested live with a temporary control account (xlsx and csv, partial then full, same file again = nothing new, undo with reason); test data deleted, counters reset.
- 2026-12-11 · **Phase 21 built and pushed** (Opus): migration `hexing_export` (tested in a rolled-back transaction, then live), `src/lib/xlsx.ts` (+ tests), `src/data/hexing.ts`, `src/pages/hexing/*`, 51 strings, admin menu + HEXING. Tested live with a temporary control account; test file deleted, counters reset.
- 2026-12-11 · Phase 17 skipped after a read-only check (nothing to move). Dara's rule saved: nothing may affect the mini form.
- 2026-12-11 · **Phases 18-20 built and pushed** (Sonnet): `src/data/review.ts`, `src/pages/review/*` (list, panel, mini map, model + 6 tests), `src/pages/field/FixReturned.tsx` + `ReturnedBox.tsx`, outbox kind `fix`, 133 new strings. Tested live (reviewer on computer and phone, supervisor on phone online and offline), test data deleted, INS counter reset to 206.
- 2026-12-11 · Phases 18-20 database pushed (migration `20261211200000_office_review`), design approved ("just build what you see fit"), design copy `docs/artifacts/phase-18-office-review.html`.
- 2026-12-11 · **Phase 16 screens built** (Sonnet). Outbox in IndexedDB (`src/data/outbox.ts`), Start/Stop and meters saved on the phone offline and sent by themselves (on open, on `online`, on focus, every 30 s), outbox sheet with "needs a fix" / open and fix, task area (transformers + ~1,858 customers) kept on the phone, "sent late" tag in work times, `captured_at`. Live test with a temporary supervisor (offline 130 s: start, 2 meters, stop; online: all sent, the duplicate refused and fixed): late start/stop marked, times kept, fixed record accepted after the task finished; test data, photos, account and counters cleaned. Two bugs found and fixed: photos were uploaded with overwrite (supervisors may not overwrite, so a resend or fix could never finish) and a refused storage upload counted as "no internet". Not done: sending with the app closed (Background Sync).
- 2026-12-11 · Phase 16 approved ("Phase 16 approved", "Start"). Database migration `offline_outbox` written and tested on the live database inside a rolled-back transaction (late start/stop, wrong phone clock, 3-day limit, late fix after finish, too-late record refused, area customers 1,858 rows / 297 KB / 45 ms for 2 transformers, mini form unchanged, other supervisor refused). Task counter reset. Pushed to main ("Push to main"), applied by the GitHub link in about 6 minutes; security advisor: only the known leaked-password warning.
- 2026-12-11 · **Handoff to a new Claude account:** `docs/HANDOFF.md` written; design-page kit saved in `docs/artifacts/kit/`, test helpers in `scripts/dev/` (no secrets: team code and passwords are passed as environment variables); `smart-meter-ops/CLAUDE.md` added (points here); all notes updated.
- 2026-12-11 · **Encroachment payments screens** (Sonnet) in `smart-meter-ops`: form switch + Payment card, "My records" card with paid/left, Omed's Records leaves them out, Payments tab (role `payments` and admin), plan amounts in Lists (admin). Fixed: the form's "left" bar was stale after a photo. Tested live with three temporary accounts (supervisor on a phone, payments officer and admin on a computer); data, photos and accounts deleted, INS counter reset. Pushed after Dara's yes.
- 2026-12-11 · **Encroachment payments database** (Opus): migration `20261211090000_encroachment_payments` — role `payments`, `encroachment_plans`, installation columns (`is_encroachment`, `customer_phone`, `payment_plan`, `first_receipt_no`), `encroachment_payments` + `encroachment_payment_log`, triggers (checks, schedule), `record_/cancel_encroachment_payment`, view `encroachment_accounts`. 20 checks in a rolled-back transaction; pushed after Dara's yes; applied by the link; advisor clean.
- 2026-12-11 · Encroachment design published (mini form look, 5 screens); Dara: "build it".
- 2026-12-10 · Phase 16 design published (offline outbox); waiting for approval. Dara then asked to do the client's encroachment idea first.
- 2026-12-09 · **Mini form:** technician name (migration `mini_form_technician`), top seal before bottom seal, number keypads. Pushed.
- 2026-12-10 · **Phase 14 built** (approved v1): migration `install_form` (Opus, pushed after Dara's OK), `src/data/install.ts`, `InstallForm`, `ScanDialog`, barcode and photo helpers, Install a meter in the started task. Tested live on phone and computer sizes; test data deleted.
- 2026-12-09 · **Phase 8 built** (approved with "best visuals, best speed"): migration `network_map` (3 read-only functions, applied to the database for testing, file waits for Dara's OK), `src/data/map.ts`, `src/pages/map/*`, admin gets the Map page, service worker keeps map tiles, Browse note, question 9 added. Tested live with a temporary planner and office account on computer and phone (search, feeders, layers, satellite, taps, shared links, Back, Arabic/English); accounts deleted, counts checked. Environment: `tiles.openfreemap.org` and `server.arcgisonline.com` allowed for testing.
- 2026-12-09 · **Data problem found:** the customer → transformer link from the KMZ is wrong (0 of 807 sampled customers near their linked transformer). Dara chose: hide it on the map, note on Browse, ask the engineer (question 9). No data changed.
- 2026-12-09 · **Phase 7 tested live** with a temporary planner (feeders, a transformer, regular/encroachment filter, 50 more, customer search, the main search by account, phone view: no sideways scroll). One bug found and fixed: searching after "show 50 more" asked the database for rows past the end (error 416); the page now belongs to its filter. Temporary account deleted, counts checked (0 test users, 85 installations, 32,287 customers).
- 2026-12-09 · Notes reorganised to save tokens: `CLAUDE.md` cut from 253 to 69 lines; each built part's notes moved to `docs/system/`, the contract to `docs/contract.md`, the decision log to `docs/decisions.md`. Nothing deleted. (Dara had asked only to discuss it; lesson recorded.)
- 2026-12-09 · **Phase 7 built** (approved v1): migration `network_browse` (search keys with Arabic folding, views `network_feeders`, `network_transformers`), Browse tab on the Network page (feeders → transformers → transformer + customers, one search box), question 8 added for the engineer (no customers for feeders 15-36). Database checked live (36 feeders, 969 transformers, search finds an account); the screens are not yet tested with an account.
- 2026-12-08 · **Phase 6 built** (Dara: "Build now, load with marks"): migration `network_data`, loaded 36 feeders, 969 transformers, 32,287 customers and 7 questions with a temporary administrator (deleted); Network page and transformer card. Found and fixed: the database's 1,000-row limit cut the mini form's team list once the transformers were loaded (both apps now read page by page).
- 2026-12-06 · Dara got `My Places.kmz` from a company engineer (Google Earth, East Baqubah network and customers). Read it (not stored in the repo: it has customers' names and phones); phase 6 artifact v3 published with the real counts, the file → system mapping and 7 questions for the engineer.
- 2026-12-06 · **Phase 13 built** (artifact v1 approved: "Build phase 13 now"): migration `work_sessions` (pushed after Dara's yes), Start / Stop with GPS (`src/lib/location.ts`, `src/data/work.ts`), running card with live clock, stop sheet (break / finished), work times with map links, unfinished tasks from earlier days on Today, "working since" on the planner's board, work times + start/stop/finish in the task's history. 27 rule checks and the screens (phone Arabic/English, location allowed and refused, planner board) tested live; test data deleted, counter reset.
- 2026-12-06 · **Phase 11 built** (approved v1): PWA (manifest, icons, service worker), install bar and guide, Today's tasks, task details, offline opening with the saved account and list. Tested live on a phone size (incl. offline); test data deleted.
- 2026-12-06 · **Phase 10 built** (approved v2 design): migration `assign_board` (tested rolled back, pushed after Dara's yes), board / teams / list views, assign panel. 11 rule checks and screens (ar/en, computer/phone) tested live with temporary accounts; all deleted, counter reset.
- 2026-12-05 · **Phase 9 built** (approved v1): migration `tasks` (tested in a rolled-back transaction, pushed after Dara's yes), Tasks page and task panel. 13 rule checks and the screens tested live with temporary accounts; all deleted, code counter reset.
- 2026-12-04 · **Phase 5 built** (approved v2): migration `lists` (pushed with Dara's go-ahead), Lists page with team cards / tables / grouped phone lists, edit panel and sheet, header + action, plural counts. Rules tested live with temporary accounts and items, all deleted afterwards.
- 2026-12-04 · **Phase 4 built** (approved v6): migration `users_and_account` (applied by the GitHub link), Users page + edit panel/sheet, My account with photo and password. Tested on the live database with two temporary accounts (22 checks: admin edits, self-edit refused, non-admin refused, new password, switch off/on, photos, history), deleted afterwards. Found: `banned_until = infinity` breaks the sign-in service's message; fix migration `20261204130000_switch_off_date` written; Dara approved pushing it.
- 2026-12-04 · Phase 4 artifact v6 + live app: Dara — "REMOVE THE YELLOWISH GRADIENT FROM THE END OF HERE" (the sidebar's foot): the gold glow behind the person card removed in the artifact and in `Sidebar.tsx`.
- 2026-12-04 · Phase 4 artifact v5: Dara — "NO NEED FOR THE LAST SIGNED IN COLUMN REMOVE IT": column removed from the list and the last sign-in copy dropped from the database plan.
- 2026-12-04 · Phase 4 artifact v4: Dara — "I DONT THINK WE NEED ALL OF THESE BOXES, A SMALL INDICATOR OF THE NUMBER OF USERS IS ENOUGH": the four figure boxes became one "5 users" pill in the search row; phone cards show role and status under the email (email in full).
- 2026-12-04 · Phase 4 artifact v3: Dara — "DO THE SAME FOR THE EDIT A PERSON PAGE". Phone sheet: centred header (photo, name, email, "Edit" tag, close), roles as one full-width list with a tick, soft team box, password box above a full-width button, history as cards, Save/Cancel pinned at the foot. Computer drawer: same parts, tick on the chosen role. Fixed an icon in a button that grew to full width.
- 2026-12-04 · Phase 4 artifact v2: Dara — "THE MY ACCOUNT PAGE ON MOBILE IS NOT ORGANIZED OR RESPONSIVE" and "ALSO MAKE THE USER ABLE TO UPLOAD THIER PROFILE PICTURE". My account: centred profile on the phone, details as one-column rows with icons (email in full), soft fields with icons; profile photo (camera or gallery, cropped square and made smaller on the device, shown in the sidebar, lists and header; remove). Data: private `avatars` store, `profiles.avatar_path`.
- 2026-12-04 · Phase 4 artifact published (users list with figures, search and filters; edit drawer: 7 roles, team, active switch, new password, history; My account with password change; phone list + sheet).
- 2026-12-04 · **Phase 3 built** (approved): migration `seven_roles` pushed and applied by the GitHub link (checked in `supabase_migrations.schema_migrations`); Dara set to `admin`; `roleFromDb` for all 7 roles; journey + your-part on every home; `LockedPage` for another role's pages. Tested on the live database with a temporary account as supervisor and as control room (computer and phone, lock page, unknown address); account deleted. Security advisor: only the Auth password setting (known).
- 2026-12-02 · Dara said "Build" for phase 3; the artifact came first because phase 3 changes the database (rule: Dara approves migrations before they go live). Artifact: journey of the meter with the role's steps in gold, a "your part" card per role, a locked-page screen, the SQL.
- 2026-12-01 · **Phase 2 built** (approved v3): `src/data/auth.ts`, real `SessionProvider` with `roleFromDb`, `SignInPage` (one form for both sizes), sign-out in the sidebar and under More, preview bar removed, `profile` page moved to phase 4. Tested on the live database with a temporary account (wrong password, wrong team code, new account, reload keeps you signed in, sign out on phone and computer, upper-case email); the account was deleted afterwards (2 real accounts remain). No database change.
- 2026-12-01 · Phase 2 artifact published (sign-in and create account, computer and phone, error and waiting states).
- 2026-12-01 · **Phase 1 v4 applied to the app** (Dara approved: "i love it"): Rudaw font, hues per page, gradient sidebar with the person at the foot, title + language top bar, welcome band, colour cards, rounded phone header, floating tab bar, rounded More sheet. Build, tests and computer/phone checks pass.
- 2026-12-01 · Phase 1 live at https://meter-ops-alpha.vercel.app. Dara: "the design looks old and not modern, and i dont like the arabic font" → artifact v4 (modern, Gulsher-style, Rudaw for Arabic) shown for approval.
- 2026-12-01 · **Phase 1 built:** Vite + React + TypeScript + Tailwind; brand theme; Arabic/English with right to left; sidebar + top bar (computer), header + bottom tabs + More (phone); pages and roles as data; placeholder pages with their phase; preview role picker (removed in phase 2); Supabase client ready; 4 unit tests; build and phone/computer checks pass. See `CLAUDE.md` → *The app shell*.
- 2026-12-01 · Phase 1 artifact v3: top bar reorganized (title alone; language, divider, user, sign-out icon grouped with more space), from Dara's comment "the items in the right looks crowded".
- 2026-12-01 · Phase 1 artifact v2: English font changed to Poppins (Dara's comment); Arabic stays IBM Plex Sans Arabic. `docs/brand.md` updated.
- 2026-12-01 · Phase 1 artifact published (shell, menus per role as a proposal, computer and phone, Arabic/English). Dara's rule recorded: few questions, artifact first.
- 2026-12-01 · Dara connected the Supabase GitHub link; checked: the four migrations match, nothing re-ran, no errors.
- 2026-12-01 · Dara's decisions: build on the one existing database (no test project, free-plan limit); connect GitHub to Supabase for auto-applying migrations. Added `supabase/config.jsonc` (CLI) and the rules in `CLAUDE.md`.
- 2026-12-01 · Pre-start check by Dara's request: database (3 tables, RLS on, policies, functions closed, no test leftovers, advisor clean except an Auth setting), repo (clean, no secrets) and Vercel (not creatable yet). Added the four live migrations as files in `supabase/migrations/`.
- 2026-12-01 · Dara's answers: phase = one feature screen to database; artifact = screens + workflow + data box; contract order; artifact as a page with a link and comments; Arabic first with English switch; approved artifacts are linked here. Plan rewritten as 30 phases in 4 blocks.
- 2026-12-01 · Dara asked for many small phases, each with an artifact (workflow/design) approved before building. Clarifying questions asked and answered; section 6 rewritten as 30 small phases.
- 2026-12-01 · Added `REFINING-AND-IMPROVING.md` (Dara's corrections and how to do better), seeded with this project's corrections so far.
- 2026-12-01 · Added `PLAN.md` (this file, first called STEPS, renamed the same day), `MEMORY.md`, `CLAUDE.md`, brand files, skills. No app code yet.
