# Meter Ops — Claude Context

Read this file first, then `MEMORY.md` (mistakes and lessons) and `REFINING-AND-IMPROVING.md` (Dara's corrections). Open `PLAN.md` and the files in `docs/` only when the task needs them.

Smart Meter Operations System for **Nawafith Alemaar** (electricity distribution, Baqubah, Diyala, Iraq): **plan → install in the field → office review → HEXING by Excel → communication check → repair tickets**. Built by Dara for the client's planners, field supervisors, office reviewers, control room, engineers and managers.

> This repository is handed to the client. Never write prices, contract money, passwords, keys, the team code or personal contact details here.

## How Dara works
- Plain, simple language. **Short answers**, main points only. One step at a time, then wait.
- Questions through the multiple-choice tool (AskUserQuestion), recommended option first with "(Recommended)". If he answers in words, that is the answer.
- Few questions: decide the best option yourself and let him comment. Don't ask what you can find out.
- **Every phase:** design artifact first → Dara approves → build → test live with temporary accounts → delete test data → push → update the notes.
- Push only when Dara says so, and **never push a migration file he has not approved** (the GitHub link applies it to the live database).
- Client-facing material: no prices, no build durations.
- Save tokens: short screenshots, reuse scripts, keep these notes short. Sessions open only `meter-ops` and `smart-meter-ops`.

## Which model
- **Opus:** designing a phase and its artifact; database work (tables, RLS, triggers, migrations); loading or moving real data (network, phase 17); bugs with an unclear cause; review before a big push.
- **Sonnet:** building screens from an approved artifact; small mini-form edits; text, colour and layout fixes; updating notes; live tests and cleanup.
- Plan with Opus, build with Sonnet. If Sonnet gets stuck or a result looks wrong, switch back to Opus for that step.
- **Before starting any task**, say which model and which effort it needs (medium for routine work: tests, building from an approved artifact, small edits, notes; high for database design, tricky bugs, loading real data and designing a phase). If this session is on the other one, tell Dara to switch (`/model`) and wait for him before starting.

## Where things live
| Thing | Where |
|---|---|
| Full app | GitHub `dara01x/meter-ops` → https://meter-ops-alpha.vercel.app |
| Mini field form (temporary, in daily use) | GitHub `dara01x/smart-meter-ops` → smart-meter-ops.vercel.app · details: `docs/system/mini-form.md` |
| Database | Supabase `smart-meter-ops` (ref `mzpnehnsscveljagzopr`, Frankfurt, free plan). **The only database**, shared by both apps. |
| Contract summary | `docs/contract.md` (first version due 1 Jan 2027) |
| Brand | `docs/brand.md`, `public/brand/` |
| Decisions (full log) | `docs/decisions.md` |
| How each built part works | `docs/system/*.md` (app-shell, users-and-lists, tasks, field-app, network, map, mini-form) |
| Plan, phase table, build log | `PLAN.md` |

## Tech and design
- Vite + React + TypeScript + Tailwind, a PWA. Supabase (Postgres, Auth, Storage, RLS). Vercel.
- Arabic first (right to left) with an English switch. Phone first for the field app, computer first for office screens.
- The client's brand: navy `#051e39` + gold `#d49836`, Rudaw for Arabic letters, Poppins for English and numbers, modern rounded cards. Colours live in the Tailwind theme; never type hex codes in screens.

## Rules for the code
- The database is the truth: checks and reports run on the server (SQL, RLS, functions).
- All database access in `src/data/`; screens never call Supabase directly.
- RLS on every table, policies per role; grant to `authenticated` on purpose, never `anon`. Role check: `private.has_role(...)`.
- Helper functions in schema `private`; `security definer` needs `set search_path = ''` and revoked execute. Run the security advisor after every database change.
- **Additive changes only** until the mini form's records are moved (phase 17): never drop, rename or tighten what the mini form uses (`profiles`, `lookup_options`, `installations`, bucket `installation-photos`, the sign-up trigger).
- Migrations: `supabase/migrations/YYYYMMDDHHMMSS_name.sql`; after a push check `supabase_migrations.schema_migrations`.
- **The database returns at most 1,000 rows per request**: read growing lists with `readAll` (`src/data/supabase.ts`).
- Dates stored in UTC, shown in Iraq time. Arabic/Kurdish digits converted before saving. A record never disappears (history kept).
- Test data: temporary accounts only, deleted afterwards, counts checked, number counters reset.

## Where we are now
*(Replace at the end of every step.)*
- **Built and live:** phases 1-7, 9-11 and 13 (shell, sign-in, 7 roles, users, lists, network data loaded, network browse, tasks, assign board, field app install, start/stop work). **Phase 8 (map) built, tested and pushed (2026-12-09). Phase 14 (installation form, with photos) built, tested and pushed 2026-12-10.**
- **Network:** East Baqubah loaded from the engineer's KMZ (36 feeders, 969 transformers, 32,287 customers); 9 questions wait for the engineer (Network page). **Question 9: the customer → transformer link in the file is wrong** (positions are right); the map hides it, Browse shows a note.
- **Mini form:** in daily use; client edits applied one by one (see `docs/system/mini-form.md`). Omed is the reviewer (`office`).
- **Encroachment payments (mini form):** design approved 2026-12-11; database pushed (role `payments`, `encroachment_plans`, `encroachment_payments` + log, view `encroachment_accounts`, record/cancel functions). Screens built and tested 2026-12-11 in `smart-meter-ops`, waiting for Dara's OK to push. Then give the `payments` role by hand (like `viewer`).
- **Then:** phase 16 (offline outbox, design waiting for approval), 17 (move the mini form's records) or 12 (supervisor's task map). The engineer's answer to question 9 decides how customers link to transformers.

## Instructions from Dara (word for word, newest first)
- 2026-12-11 · Client on encroachment: "If he pays full, he pays full. If he pays an installment, he pays the first installment, then the other one should be recorded in our systems so we can track it." · "we should assign a certain rule for one of our employee" · "the installation would not go to immediate review because he is not responsible for that part" → see `docs/system/mini-form.md`.
- 2026-12-10 · "approved, build phase 14" → see `docs/system/field-app.md`.
- 2026-12-09 · "Yes, the technician name should be typed and it is required." → mini form (see `docs/system/mini-form.md`).
- 2026-12-09 · "The map is the most important part is the map make sure it's raelly good , fast and everything in it is the best" and "Make sure everything is correct and the map has the best visuals and the best speed and performance" → see `docs/system/map.md`.
- 2026-12-09 · "when saying wich agent please tell me the effort as well" → see *Which model*: name the model and the effort.
- 2026-12-09 · "before you start, you tell me to change to Opus or change to Sonnet" → see *Which model*: name the model first, wait if a switch is needed.
- 2026-12-09 · "add the Sonnet and Opus rules to the notes" → see *Which model* above. Gulsher HR and Deutschland POS are no longer opened with this project (meter-ops has its own skills).
- 2026-12-04 · "THe think is i think we should import these data and make it ready for the compnay to use" → we load the company's data ourselves; no import screen.
- 2026-12-04 · "i gave you the full access during development on the database no need for me to accets the edit or sibmits" → Supabase tools allowed without asking (remove before handover); migration files still need his approval before a push.
- 2026-12-01 · Few questions: build the artifact with the best choices and let Dara comment.
- 2026-12-01 · Phases are small slices, each approved by an artifact before building.

## Latest decisions (full log in `docs/decisions.md`)
- 2026-12-11: Encroachment payments approved; database pushed, mini form screens built and tested (not pushed yet).
- 2026-12-09: Phase 8 map built (MapLibre, OpenFreeMap streets, Esri satellite, points kept on the device). The customer → transformer link is hidden until the engineer answers question 9 (Dara chose "honest map + ask").
- 2026-12-09: Opus for design, database, real data and hard bugs; Sonnet for building from an approved artifact and routine work. Sessions open only meter-ops and smart-meter-ops.
- 2026-12-09: CLAUDE.md shortened; details moved to `docs/` (save tokens).

## Keep these notes alive
At the end of every step: update *Where we are now*; add Dara's new instructions word for word; add a line to `docs/decisions.md` (and the latest here, keep 4); update the part's file in `docs/system/`; tick `PLAN.md` and its build log; add mistakes and lessons to `MEMORY.md`; Dara's corrections to `REFINING-AND-IMPROVING.md`. Keep this file under ~100 lines.

## Commands
`npm install` · `npm run dev` · `npm run build` (typecheck + build) · `npm test` (vitest).
