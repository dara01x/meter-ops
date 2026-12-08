# Meter Ops — Claude Context

**Start every session by reading this file, then `MEMORY.md` (what went wrong and what we learned), then `PLAN.md` (the architecture, the build plan, what is done), then `REFINING-AND-IMPROVING.md` (what Dara corrected before: follow it).**

Smart Meter Operations System for **Nawafith Alemaar** (electrical distribution company, Baqubah, Diyala, Iraq).
One system for the life of a smart meter: **plan → install in the field → office review → register in HEXING → confirm
communication → repair tickets**. Built by Dara (developer) for the client's planners, field supervisors, office staff,
control room, technical engineers and managers.

> **This file is the project's memory.** Agents working here must keep it current (see *How to keep this file alive*).
> **This repository is handed to the client at the end**, so never write prices, contract money, passwords, keys, the
> team code or personal phone numbers/emails here.

---

## How Dara works
- Plain, simple language. **Short answers**, only the main points. One step at a time, then wait.
- Questions: use the **multiple-choice question tool** (AskUserQuestion): up to 4 questions per call, 2-4 options each, the recommended option first and marked "(Recommended)". If Dara declines the tool and just talks, take his message as the answer.
- Don't ask what you can find out. Say what you did and what is next.
- Don't push to GitHub unless Dara says so (a Stop hook in Dara's environment may ask to push untracked files: then do it).
- Client-facing material (documents, screens the client sees): no per-part prices, no build durations.
- Dara's other projects: `gulsher-hr` (the big Gulsher platform: copy its patterns, never change it from here) and
  `duetchland-pos` (Deutschland Boutique POS: same). Both have a long `CLAUDE.md` worth reading for ideas.

## The contract (what we promised, in short)
Contract signed 30 November 2026. First working version **ready on 1 January 2027**, then the client tests (up to 7 days).
Milestones: Start 30 Nov · Client data 4 Dec · Foundation 7 Dec · Planning and field app 21 Dec · Review and control room
28 Dec · Tickets, dashboards and stock 1 Jan · Handover for acceptance.

**The System includes** (Article 2):
1. Planning and task assignment: date, team, supervisor, location, substation, feeder, transformers, task type, target, priority.
2. Field app for supervisors, installed on the phone from a link (PWA): sign-in, map and house list, Start/Stop work with
   automatic time and GPS, the full installation form, barcode scan, photos, send. **Works with or without internet**: with
   internet each record goes to the office at once; without, the phone saves it and sends it by itself when internet returns.
3. Office review with automatic checks; accept, or return with a reason.
4. **HEXING registration by Excel**, three steps: the System exports approved meters to Excel → staff upload the file to HEXING →
   staff import HEXING's result file back and update each meter's HEXING status.
5. Control room with **four separate statuses per meter** (approved / registered in HEXING / communicating / technical issue),
   last-updated time, outdated marking, and a map of all meters.
6. Technical tickets: Open → Assigned → In progress → Repair completed → Waiting for control room check → Closed, with reopen and full history.
7. Individual accounts and roles: planner, field supervisor, office reviewer, control room, technical engineer, manager, administrator.
8. Management dashboards with Excel export.
9. Meter stock tracking: warehouse → installed, returned or damaged.
10. PostgreSQL database with map support; Arabic and English interface.

**Not included:** automatic HEXING sync/API (separate job, only if HEXING gives API documents), ArcGIS or Power BI connections,
hosting/licences/third-party fees (the client pays and owns those accounts), other task types (surveys, replacements,
inspections), iOS/Android store apps.
**Also promised:** one month of free defect fixing after acceptance; the System owner after final payment is the client
(source code, database, accounts); consumer, meter and network data always belongs to the client.

## Tech stack
- **Vite + React + TypeScript + Tailwind**, a **PWA** (installable, offline outbox for the field app).
- **Supabase** (PostgreSQL + PostGIS for the map, Auth, Storage, Row Level Security). **Vercel** for hosting.
- Arabic first, English switch, **right-to-left** layout. Phone first for the field app; computer first for the office screens.
- The same stack as `gulsher-hr` on purpose: reuse its habits (one shared look, role-based menus, page-by-page access if needed).

## Design (the client's own look)
The app uses **the company's brand from its website**, not our own style. Full details, hex codes and the logo files: `docs/brand.md`
and `public/brand/`. In short: **navy `#051e39` + gold `#d49836`** on white and light grey, logo with the gold brackets and the
lightning bolt, **Rudaw for Arabic (Arabic letters only) and Poppins for English and numbers**, **modern like the Gulsher platform** (rounded cards and controls, soft colour washes, icon tiles, soft shadows),
Arabic first and right to left. Put the colours in one Tailwind theme (`tailwind.config`) and use them by name; never type hex codes in screens.
Dark navy for the sidebar/header and the sign-in panel (logo `logo-mark-light.svg`), light page for working screens.

## Where things live
| Thing | Where |
|---|---|
| This app (full system) | GitHub `dara01x/meter-ops`, live at **https://meter-ops-alpha.vercel.app** (Vercel project `meter-ops`, separate from the mini form) |
| Mini field form (temporary, running) | GitHub `dara01x/smart-meter-ops`, live at `smart-meter-ops.vercel.app` |
| Database | Supabase project `smart-meter-ops`, ref `mzpnehnsscveljagzopr`, Frankfurt, in Dara's organization **Nawafith Alemaar Meter Ops** (free plan). **The only database** (no separate test project: the free plan allows 2 and both are used; Dara chose this on 2026-12-01). To be transferred to the client's own account at handover (the client pays hosting). |
| Photos | Supabase Storage bucket `installation-photos` (private) |

## What already exists (the mini field form)
A temporary plain-JavaScript page so supervisors can enter data while this app is built. **Its tables are live and used.**
- `profiles` (id, full_name, role, team) — since phase 3 the role is one of `supervisor`, `office` (= office reviewer), `admin`, `planner`, `control`, `engineer`, `manager`; `lookup_options` (teams, feeders, transformers),
  `installations` (one row per installed meter: task, team, account, area, feeder, transformer, meter type, old/new serial and
  reading, GPS, three photo paths, notes, status pending/approved/returned, review note, who/when).
- A unique index refuses a duplicate new-meter serial (case/space-blind). Photos go to `<user id>/<client id>/old|new|final.jpg`,
  shrunk in the browser to about 1280 px.
- **Sign-up is open but locked with a team code** that lives in `private.app_secrets` (never in code or in this file). A
  `before insert` trigger on `auth.users` refuses sign-ups without the right code; `private.handle_new_user` makes the profile
  (role `supervisor`, team chosen at sign-up). "Confirm email" is off. Users made in the Supabase dashboard with "Add user"
  carry no code and are refused: use the app's sign-up, or insert with the code in the metadata.
- The office role is given by hand (`update public.profiles set role = 'office' ...`).
- **Client's edits (2026-12-06)**: no typed task ID — each new record gets **INS-0001…** from `private.installation_code_seq` (trigger `private.installation_code`, only when none is sent; old records keep theirs); three photos `photo_seal_bottom`, `photo_seal_top`, `photo_coupon` (bottom seal, top seal, coupon/قسيمة numbers — photo only, Dara's choice; required by the form since later the same day, columns stay nullable for old records); the new meter's initial reading is no longer asked (`new_reading` nullable). Migrations `20261206120000_mini_form_auto_id_seal_photos`, `20261206130000_mini_form_new_reading_optional`. **View-only account (`viewer` role, migration `20261206140000_mini_form_viewer_role`)**: for the person who copies records into the company's own system — opens on Records (every team, search, details, photos, Excel), no approve/return, no Lists, cannot add records. Given by hand: they sign up with the team code, then `update public.profiles set role = 'viewer'` (the new app doesn't know this role; its Users page shows it as plain text). **Reviewer can edit (2026-12-08)**: *Edit details* on a record lets `office`/`admin` correct the typed fields (migration `20261208100000_mini_form_office_edits_details`, column update grants; GPS and photos locked; no history kept, Dara's choice). **New look (2026-12-08, design https://claude.ai/artifact/MrFLdJYPg1VDMrB72byBxn approved)**: company navy/gold, Rudaw + Poppins (`fonts/rudaw.ttf`, `logo.svg`), numbered form sections, photo grid, fixed send bar saying what is left, record cards, reviewer status counts + team filter + date filter (From / To / Today, by Iraq date) and meter type filter (added 2026-12-08) + side detail panel (computer) or cards + pop-up (phone). The final installation photo is labelled **House photo / صورة المنزل** (2026-12-08; still `photo_final`). More client edits to discuss one by one.
- Phase 2 moves these records into the new app's schema; keep them.

## Rules for the code
- **The database is the truth.** Reports and checks are worked out on the server (SQL/RLS/functions), never trusted from the screen.
- All database access in one place (`src/data/`); screens never call Supabase directly.
- **Every table has Row Level Security on**, and policies per role. A supervisor sees only their own records; office, control
  room, managers see what their role needs. Public API access to new tables is **off**: grant `select/insert/update` to
  `authenticated` on purpose, never to `anon`.
- Helper functions go in the `private` schema (not exposed by the API). A `security definer` function needs
  `set search_path = ''` and `revoke execute ... from public, anon, authenticated` unless it must be callable.
- After every database change run Supabase's **security advisor**; it must report nothing.
- Money is not part of this system. Dates are stored in UTC and shown in Iraq time (UTC+3).
- Photos: private bucket, shrunk before upload; staff read only what their role allows (signed links).
- A record never disappears: status changes (returned, approved…) are history, kept with who and when.
- Offline outbox (field app): ids are made on the phone so a record is never saved twice; resend is safe.
- Arabic and Kurdish digits typed by users are converted to normal digits before saving.
- Work on `main`. Keep the app deployable at every step; write migrations as SQL files in `supabase/migrations/`.
- **One database, shared with the live mini form.** Until phase 17 (records moved) every database change must be **additive**: add tables, columns, policies; never drop, rename or tighten anything the mini form uses (`profiles`, `lookup_options`, `installations`, the `installation-photos` bucket, the sign-up trigger). Test data you create must be deleted after the test and the counts checked.
- **Migrations are applied by Supabase's GitHub link** (Dara's choice, 2026-12-01): a push to `main` that contains a new file in `supabase/migrations/` changes the live database. So **never push a migration file Dara has not seen and approved**, and name files `YYYYMMDDHHMMSS_name.sql` with a version later than the last applied one. After a push, check it arrived: `select version, name from supabase_migrations.schema_migrations order by version;` (or `list_migrations`). If the link has not been connected yet, apply with the Supabase connector and keep the file identical.

## Phases (the plan)
The plan is **30 small phases in 4 blocks** (foundation, planning and field app, review and control room, tickets/dashboards/stock). The list, how every phase runs (questions, artifact, wait for approval, build, update the files) and each phase's status are in **`PLAN.md` section 6**. **Never build a phase before Dara approves its artifact.** Read the *Instructions from Dara* section below first.

## Where we are now
*(Keep this section up to date at the end of every step.)*
- 2026-12-06: **Phases 1-5 and 9-11 done**: live at https://meter-ops-alpha.vercel.app (modern shell, sign-in, the 7 roles with their homes and page locks, the administrator's Users page, My account with profile photo). Dara is administrator. 7 accounts (Dara + 6 who signed up, all supervisors; includes a second "Dara Mustafa SALEEM" and a "Salah" account, not made by the tests).
- Fix migration `20261204130000_switch_off_date` (approved by Dara): a switched-off person is now told so at sign-in. **Phase 5 (Lists) built** (https://claude.ai/artifact/PV2qwQmp5YVsUfKGTFpDaH approved). Phase 6 (network data, v2: we load it ourselves) **on hold**, with 7 and 8, until the company sends its data (Dara asked them, 4 Dec). **Phase 9 (planner: create a task) built** (https://claude.ai/artifact/AemSW1qMfnJ56jXhBCRDBV approved). **Phase 10 (assign and daily board) built** (https://claude.ai/artifact/PBx4FtFp8F3n6tTdszDLez, v2 design approved). **Phase 11 (field: install and today's tasks) built** (https://claude.ai/artifact/UA2AUfegPnwuGDmGxnRUfa approved). Phase 12 on hold (needs the house data); **Phase 13 (Start/Stop work with time and GPS) built** (https://claude.ai/artifact/PupzAKK8Yu7Kq5v9QsSdvZ approved). A company engineer sent **`My Places.kmz`** (Google Earth, East Baqubah: 36 feeders, 960 transformers with details, 32,287 customers by transformer — 12,727 regular, 19,560 encroachment — and lines/poles). **Phase 6 built and loaded (2026-12-08)**: design v3 https://claude.ai/artifact/BBXHsDEtpYQjy1o1umQhse approved ("Build now, load with marks"); 36 feeders, 969 transformers (41 marked to check), 32,287 customers (all linked to a transformer) are live; 7 questions sent to the engineer (Dara sends them by WhatsApp). Next: phase 7 (network browse) or 14 (installation form).
- 2026-12-08: Omed (the company's engineer, mini form) moved from `viewer` to `office` (reviewer) at Dara's request: all 85 records were stuck on pending because nobody could review them.
- Waiting on the client: the engineer's answers to the 7 network questions (on the Network page).

## Instructions from Dara
*(Dara gives these before a phase. Copy them here word for word, with the date, then follow them. Newest first.)*
- 2026-12-04 · "I have asked the company to give me the data they have. Let's put this on hold now and move to the next stage." → phases 6-8 on hold; next is phase 9.
- 2026-12-04 · "THe think is i think we should import these data and make it ready for the compnay to use" → the company's network data is checked and loaded by us (developers), not imported by the company in the app.
- 2026-12-04 · "i have to accept each atabse edit now, whih i dont want, i gave you the full access during development on the database no need for me to accets the edit or sibmits" → `.claude/settings.json` allows every Supabase tool without asking. Data changes and checks may run without asking him; **migration files still need his approval before a push** (they change the live database through GitHub). Before handover, remove this rule.
- 2026-12-01 · **Few questions: build the phase's artifact with the best choices and let Dara comment on it.** Ask first only when it is very important (full words in `PLAN.md` section 7).
- 2026-12-01 · **Phases are small slices, each approved by an artifact before building** (full words in `PLAN.md` section 7). Never build a phase before Dara approves its artifact.

## Decisions log
*(One line each: date, what was decided, why.)*
- 2026-11-30: Field input stopgap is our own mini form, not Microsoft Forms or Google Forms (client has no Microsoft 365; Google Forms has no GPS and needs sign-ins).
- 2026-11-30: Supabase Auth with email + password; open sign-up locked by a team code (supervisors are the client's own staff, link shared only with the team).
- 2026-12-01: New repository `meter-ops` for the full app; the mini form stays in `smart-meter-ops` until supervisors move over.
- 2026-12-01: Stack Vite + React + TypeScript + Tailwind (same as Gulsher).
- 2026-12-08: Phase 6 built: "Build now, load with marks" (Dara) — load everything, mark what is unclear, fix after the engineer answers. Feeders keep the folder's number; جبينات is a 10th feeder file (T 10-xx), المعسكر's transformers are T 11-xx; folders 21-23 hold T 20/21/22 (the duplicates). Lines and poles wait for the map (phase 8).
- 2026-12-08: Mini form: the reviewer may correct typed details (no edit history, Dara: "no need"); new look in the company's brand (the earlier "mini form keeps its plain look" decision is replaced).
- 2026-12-08: Omed made the mini form's reviewer (`office`) so he can approve and return records (Dara); the `viewer` role stays for anyone who should only read.
- 2026-12-06: Mini form edits for the client, discussed one at a time (Dara): automatic number INS-0001 instead of the typed task ID; seal and coupon as photos only, required in the form; new meter's initial reading removed; a view-only `viewer` account (Dara: no dashboard, just the records' details). Phase 6 on hold until these edits are done.
- 2026-12-06: The engineer's KMZ is handled as phase 6 (Dara chose "Design the import"): feeders and transformers go into Lists (+ a transformer details card), customers into a new table, lines and poles as map layers; the file never goes into the repo (names and phones).
- 2026-12-06: Phase 13 approved and built: time from the server, GPS from the phone with accuracy, start without location allowed (marked), Stop = break or finished, one open session per supervisor, status in progress/done only through Start/Stop, needs internet until phase 16.
- 2026-12-06: Phase 12 (map and houses) waits for the company's house data; skipped to phase 13 (Dara's choice).
- 2026-12-06: Phase 11 approved and built: the app installs from the link (Android prompt, iPhone guide), opens offline with the account and the last task list kept on the phone (cleared at sign-out).
- 2026-12-06: Phase 10 approved (v2 design — v3 'calm' tried and reverted) and built: choosing the supervisor sets the team; in progress/done only from the field app; supervisors see only their own tasks.
- 2026-12-05: Phase 9 approved and built: one task type (smart meter installation), feeder/transformers from Lists until the network data arrives, tasks never deleted (cancel with reason), numbers T-0001….
- 2026-12-04: Phase 5 approved (v2 phone design; the slim header of v3 dropped — Dara: "ignore that last edit") and built: lists stay in `lookup_options` (the mini form reads it), hidden instead of deleted when used.
- 2026-12-04: Phase 4 approved and built: admin edits others (role, team, on/off, new password, removes photo), never their own role/team/status; history of every change; profile photos for everyone.
- 2026-12-04: Phase 3 approved: 7 roles in the database (mini form's names kept), `private.has_role` for table rules, Dara made administrator.
- 2026-12-01: One Supabase project only (no test project; free plan limit). Migrations auto-applied from GitHub to it, so migration files are pushed only after Dara approves; changes stay additive until phase 17.
- 2026-12-01: Phases are small slices (one feature, screen to database), each shown as an artifact (screens + workflow + data box, Arabic first, link with comments) and approved by Dara before building; contract order.
- 2026-12-01: Design made modern like Gulsher and Arabic font changed to **Rudaw** (Dara: "looks old and not modern… i dont like the arabic font"); approved ("i love it") and applied to the app the same day.
- 2026-12-01: English letters and numbers in **Poppins** (Dara), Arabic stays IBM Plex Sans Arabic.
- 2026-12-01: The design follows the client's website (navy and gold, their logo, IBM Plex Sans Arabic), asked for by Dara; the mini form keeps its plain look.

## Lessons learned
Moved to **`MEMORY.md`** (changes, mistakes, fixes and lessons). Read it after this file, at the start of every session, and add to it yourself.

## How to keep this file alive
This file works only if it stays true. At the end of every step, before you answer:
1. **Where we are now**: replace it with the real state (done, next, blocked, waiting on the client).
2. **Instructions from Dara**: record new ones word for word with the date. They stay until Dara withdraws them.
3. **Decisions log**: add one line for every decision, with the reason.
4. **`PLAN.md`**: tick the steps you finished, update *Current position*, record every new instruction from Dara word for word, add a line to the *Build log*, and when you build or change a table, screen or folder, update the architecture, folder structure or data model sections so they match the code.
5. **`REFINING-AND-IMPROVING.md`**: if Dara said he did not like something or told you how to do it better, add an entry in his words with the rule and how to check it; and run its *Check before you answer* list before you reply.
6. **`MEMORY.md`**: add every important change, mistake, fix or lesson (anything that surprised you, broke, was corrected by Dara, or took more than one try). This is how the next agent acts better: do not skip it.
7. When a part of the system exists, document it here under its own heading (what it is, its tables/routes, its rules, its tests), the way `gulsher-hr`'s file does.
8. Fix anything in this file that is no longer true. Never leave a wrong line in place.
Keep it plain and short. Never add prices, passwords, keys, the team code or personal contact details.

## The app shell (phase 1, built 2026-12-01)
- `src/main.tsx` → `LanguageProvider` (`src/i18n/`) → `SessionProvider` (`src/app/session.tsx`) → `App.tsx` routes: `/` goes to the role's first page, `/:page` shows a page. A page not in the role's menu sends the person to their first page (the real lock with the database is phase 3).
- **Pages and roles are data**: `src/app/pages.ts` (every page, its icon, the phase that builds it, its name and one line in Arabic and English) and `src/app/roles.ts` (the 7 roles and their menus, `splitTabs` for the phone). Add a page there first.
- **Layout** (`src/components/layout/`, modern design v4 approved 2026-12-01): computer (md and up) = navy gradient `Sidebar` (no gold glow; logo tile, menu with icon tiles, gold tile on the current page, the person + sign-out at the foot) + `TopBar` (page title with a small trail, language chip); phone = rounded navy `PhoneHeader` (greeting by Iraq time on the role's first page, else the page title) + floating `BottomTabs` (up to 4 tabs, otherwise 3 + a rounded "More" sheet). Home: navy welcome band + `PageCard`s (colour wash, icon tile, phase pill, arrow). Not-yet-built pages show `PlaceholderPage`.
- **Colours per page**: `src/app/hues.ts` (each page has a calm hue: colour + tint; `mixHex` for borders). Theme values live there and in `tailwind.config.ts`, never typed in screens.
- **Fonts**: Poppins (Google) for English and numbers; **Rudaw** (`public/fonts/rudaw/`, `@font-face` in `src/index.css` with `unicode-range` = Arabic script only) for Arabic.
- **Words**: `src/i18n/strings.ts` (Arabic and English; a test checks both have the same keys). The language is saved on the device (`mo-lang`); `<html dir lang>` follows it.
- Brand in `tailwind.config.ts` (navy, gold, paper, line, ink, muted, ok/warn/bad; Poppins + IBM Plex Sans Arabic). Logo files are served from `/brand/`.
- Supabase client: `src/data/supabase.ts` (URL and publishable key from `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY`, falling back to the project's public values). Not used until phase 2.

## Sign-in (phase 2, built 2026-12-01)
- `App.tsx`: while the session loads, a navy splash; signed out → `SignInPage`; signed in → the shell. There is no `/sign-in` address: any address shows the sign-in when nobody is signed in, and the page they asked for after.
- **`src/data/auth.ts`** (the only place that talks to Supabase Auth): `signIn`, `signUp` (name, team and the team code go in the user metadata; the database trigger checks the code and makes the `profiles` row), `signOut`, `fetchMyProfile`, `listTeams` (the one thing readable before sign-in). Emails are trimmed and lower-cased; Arabic digits become normal digits. Errors are turned into `wrong · many · network · emailUsed · teamCode · unknown`; "Database error saving new user" **means a wrong team code**.
- **`src/app/session.tsx`**: `SessionProvider` follows Supabase's session (kept on the device until sign-out), reads the person's `profiles` row and maps the role with **`roleFromDb`** (`supervisor`→field supervisor, `office`→office reviewer, `admin`→administrator; anything unknown → no access: signed out with "This account has no role yet"). `usePerson()` inside the shell. If the account row cannot be read, the person stays signed out (no guessing a role).
- **`src/pages/auth/`**: `SignInPage` (one form for every size, its classes change at md: navy brand panel + white form on a computer; navy top + white sheet with one rounded corner on a phone), tabs *Sign in / New account*, show/hide password, errors in a red box with the wrong fields outlined, a spinner while waiting. `Field` = labelled rounded box (soft grey on a phone, bordered on a computer); the box shows focus, the input draws no outline.
- Sign out: the button beside the person at the foot of the sidebar; on a phone under **More** (every role's phone bar now has More, because sign-out lives there).
- No database change in this phase. No email password reset yet (no email sender): "Ask the system administrator".

## Roles and home screens (phase 3, built 2026-12-04)
- **Database** (migration `20261204100000_seven_roles`, applied by the GitHub link): `profiles.role` accepts the 7 roles; the mini form's 3 stay (`office` is the office reviewer). **`private.has_role(variadic roles text[])`** (security definer, executable by `authenticated` only) is the tool for every new table's rules: `using ((select private.has_role('planner','admin')))`.
- **App**: `roleFromDb` maps all 7 (`office` → reviewer; anything else → no access). `src/app/roles.ts` holds each role's menu, its **steps** of the meter's journey and its **part** (one sentence, Arabic + English), plus `JOURNEY` (6 steps and their owner role) and `rolesWithPage`.
- **Home** (`HomePage` + `src/pages/RoleIntro.tsx`): welcome band, `Journey` (6 steps, the role's steps in gold; computer only), `YourPart`, then the sections. Roles whose first page is not *home* (supervisor: today's tasks; manager: dashboards) get the band, journey and part above that page.
- **Lock**: an address that belongs to another role shows `LockedPage` (who the page is for, *Back to home*); an unknown address goes to the role's first page. The data itself is locked by each table's rules (from phase 4 on, with `has_role`).
- Roles are changed by hand until phase 4 (`update public.profiles set role = '…' where id = …`). Dara's account is `admin` (approved 2026-12-04).

## Users and My account (phase 4, built 2026-12-04)
- **Database** (migration `20261204120000_users_and_account`): `profiles` gained `email` (kept in step with `auth.users`), `active` (default true) and `avatar_path`. `private.has_role` now also needs `active`, so a switched-off account has no role in any table's rules.
  - **Who changes what**: the administrator updates other accounts (`role`, `team`, `active`, `avatar_path` only — column grants); everyone updates their own row, but the trigger `private.guard_profile_update` refuses your own role, team or status (so the system is never left without an administrator) and refuses a non-admin editing someone else.
  - **History** `profile_changes` (role, team, active, photo, password; who, when), written only by the trigger, read only by the administrator.
  - **Switching off** sets `auth.users.banned_until`, so the person cannot sign in to this app or the mini form; switching on clears it.
  - **New password by the administrator**: insert `{profile_id, new_password}` into `password_resets`; a trigger checks the administrator and the length (8+), sets the password (bcrypt) and logs it; the row is never kept.
  - **Photos**: private bucket `avatars` (2 MB, jpeg/png/webp), `<user id>/photo-<time>.jpg`; signed-in people can view, each person uploads/changes only their own folder, the administrator can delete any.
- **App**: `src/data/users.ts` (list, update, set password, history, signed photo links, set/remove photo, teams), `src/lib/images.ts` (`squarePhoto`: centre-crop 256 px JPEG). `Person` carries `avatarUrl`; `useSession().refresh()` re-reads it after a change.
- **Screens**: `/users` (`src/pages/users/UsersPage.tsx`, administrator): search (Arabic letters folded) with a small `shown / all users` pill, filters role · team · status; a table on a computer, a card per person on a phone; each opens `EditPerson` (a side panel on a computer, a tall sheet on a phone): 7 roles with a tick, team, *Account active* switch, new password + Set, remove photo, history, Save/Cancel pinned. Your own row: role, team and switch locked with a note. `/profile` (`src/pages/AccountPage.tsx`, every role, reached from the person card in the sidebar or the avatar in the phone header): photo (camera button, add/change/remove), email · team · joined (changed by the administrator), change own password (twice, 8+).
- Sign-in: a switched-off account is told so (`errSwitchedOff`; `banned_until` is 2999-12-31, never `infinity` — migration `20261204130000_switch_off_date`).
- Tested on the live database with two temporary accounts (every rule above, both directions); deleted afterwards (5 real accounts, no history rows, no photos left).

## Lists (phase 5, built 2026-12-04)
- **Database** (migration `20261204140000_lists`): `lookup_options` gained `active` (shown/hidden), `feeder_id` (a transformer's feeder; only transformers, must point at a feeder) and `updated_at`; a name is unique in its list ignoring spaces and capitals; names are trimmed, 1-80 characters.
  - **Who**: everyone signed in reads the shown items (the administrator also the hidden); the sign-up page (anon) sees shown teams only; the administrator adds, renames, hides/shows and deletes; office reviewers can still add/delete from the temporary form.
  - **Rename a team** → `private.lookup_before_change` moves its members (`profiles.team`); the guard on profiles lets this one change through (setting `app.team_rename`). Installations keep the text they were saved with.
  - **Delete** only when never used (`private.lookup_before_delete`: a team with people or installations, a feeder with transformers or installations, a transformer with installations → "in use. Hide it instead").
  - **History** `list_changes` (add, rename, hide, show, feeder, delete; who, when), written by `private.lookup_log`, read by the administrator. **Usage** view `list_usage` (security invoker): people, installations, transformers per item.
  - New accounts can only join a shown team.
- **App**: `src/data/lists.ts`, `src/i18n/plural.ts` (`countText`: "شخصان", "3 أشخاص", "11 شخصاً"), `src/pages/lists/ListsPage.tsx` + `EditItem.tsx`. Computer: tabs with counts + New, search with `shown of all`, team cards, feeder/transformer table, feeder chips for transformers, side panel. Phone: segmented tabs, grouped lists under small titles (hidden in their own group, transformers grouped by feeder), the **+ in the phone header** (`useHeaderAction`, `src/components/layout/HeaderAction.tsx` — any page can put one action there), grey sheet with a white card per part.
- Tested live with temporary accounts and items (20 rule checks, both directions, and the screens on computer and phone); all deleted afterwards.
- Team pickers (sign-up, Edit a person) show shown teams only (a person's current hidden team still shows in their own picker).

## Tasks (phase 9, built 2026-12-05)
- **Database** (migration `20261205090000_tasks`): `tasks` (code `T-0001` from `private.task_code_seq`, `task_date`, `area`, `feeder_id` → a feeder in `lookup_options`, `task_type` = `install` only, `target` 1-5000, `priority` normal/high/urgent, `notes` ≤ 500, `status` waiting/assigned/in_progress/done/cancelled (phase 10), `cancel_reason`, `created_by`), `task_transformers` (task ↔ transformer), `task_events` (create, edit per field, add/remove transformer, cancel; who, when).
  - **Who**: planner and administrator create, edit and cancel; manager, office reviewer and control room read; supervisors see nothing yet (phase 10 gives them their own). No task is deleted (no delete grant).
  - `private.task_before_change`: trims, checks the feeder is a feeder, sets the code / creator / status on insert, refuses any change to a cancelled task, needs a reason to cancel. `private.task_log` and `private.task_transformer_change` write the history (transformers added while the task is being created are not logged).
  - **`public.save_task(...)`** (security invoker — runs with the caller's own rules) creates or changes a task and its transformers in one step and returns the code.
  - The phase 9 gap (deleting a task by hand tripped the transformer trigger) was fixed in phase 10.
- **App**: `src/data/tasks.ts`, `src/pages/tasks/TasksPage.tsx` (This week / Today / Tomorrow, search, a card per task on a computer, grouped rows on a phone, totals of meters per day), `TaskPanel.tsx` (new · details · edit · cancel with reason · history; side panel on a computer, full screen on a phone), `TaskBits.tsx` (priority and status pills). `iraqDay` / `dayLabel` in `src/lib/dates.ts`. The + in the phone header opens New task.
- Tested live with a temporary planner and supervisor (13 rule checks and the screens on computer and phone); all deleted, the number counter reset to T-0001.

## Assign and daily board (phase 10, built 2026-12-06)
- **Database** (migration `20261205120000_assign_board`): `tasks.supervisor_id` (→ profiles), `team_id` (→ the team in `lookup_options`), `assigned_at`, `assigned_by`; statuses waiting · assigned · in_progress · done · cancelled; history actions `assign` / `unassign`.
  - The planner (or admin) sets only `supervisor_id`; `private.task_before_change` checks it is an active field supervisor, **sets the team from the supervisor's team** and the status (assigned / back to waiting). No reassigning or cancelling once work started; in progress / done can't be set by the planner ("The status follows the work in the field" — the field app sets them in phase 13).
  - **Rules**: a supervisor reads the tasks given to them and their transformers (`tasks read own`); planner, manager and control room read staff names (`staff read profiles`).
  - The phase 9 delete fault is fixed (`task_transformer_change` returns when the task is gone).
- **App**: `src/pages/tasks/TasksPage.tsx` now has three views — **List** (week/today/tomorrow + search), **Board** (one day with arrows, a team filter, four columns with a coloured top, count and meters; uniform cards: code + priority dot, area, feeder · transformers, supervisor + meters or "Not assigned · Assign"), **Teams** (a table: team, supervisors, tasks, meters, statuses). Phone: the view switch, the day, then status tabs with counts. `AssignPanel.tsx` (supervisors grouped by team with their load that day; Assign / Remove assignment). `TaskPanel` shows *Who does it* with Assign / Change. `data/tasks.ts`: `listSupervisors`, `assignTask`.
- Tested live with a temporary planner and two supervisors (11 rule checks, the screens in Arabic and English on computer and phone); all deleted, the number counter reset.

## Field app: install and today's tasks (phase 11, built 2026-12-06)
- **No database change.** The supervisor reads only their own tasks (phase 10 rule).
- **PWA**: `public/manifest.webmanifest` (name «نظام العدادات الذكية», short «العدادات», navy, standalone, portrait), PNG icons in `public/icons/` (192, 512, maskable 512, apple-touch 180 — the logo on navy, made with Playwright from `logo-mark-light.svg`), iPhone meta tags in `index.html`. `public/sw.js`: keeps the app's files (pages network-first with the saved page offline; `/assets`, icons, fonts, brand cache-first); never caches data. Registered only in the production build (`src/lib/install.ts`, `registerServiceWorker`).
- **Install**: `src/lib/install.ts` keeps Chrome's `beforeinstallprompt` (`promptInstall`), detects iPhone and an installed app. `src/pages/field/InstallBar.tsx`: the bar on a phone that has not installed (Install / Later = 7 days), and `InstallGuide` (Android | iPhone steps).
- **Today's tasks** (`src/pages/field/TodayPage.tsx`, the supervisor's first page `/today`): summary (tasks · meters, team, updated time), today's cards by priority (coloured edge by status), tomorrow's small cards, no-tasks state, task details panel (facts, transformers, planner's note, Start work disabled until phase 13). Refreshes on opening, every minute, on focus and when the internet returns.
- **Offline**: the last list is kept on the phone (`mo-today-<user id>`), and the account as last read (`mo-me`) so an installed app opens without internet (`session.tsx` uses it when offline or when the account cannot be read); both are removed at sign-out. The database still checks every request when online.
- Tested live on a phone size with a temporary planner, supervisor and three tasks: today/tomorrow, install guide, details, and opening offline from the saved files (instant); all deleted, the counter reset.

## Start and stop work (phase 13, built 2026-12-06)
- **Database** (migration `20261206090000_work_sessions`): `work_sessions` (id made on the phone; task, supervisor, `started_at`/`stopped_at` from the server, start/stop lat, lng, accuracy, `stop_kind` break/finish, phone times). One open session per supervisor (unique partial index). Supervisor reads own, planner/admin/manager/office/control read all; insert and the stop update only by the supervisor (column grants); no delete.
  - `private.work_before_change`: on start the task must be theirs, assigned or in progress, not a future day, and no other open session; a resend of the same id is skipped quietly. On stop only the stop fields are taken; the time is the server's.
  - `private.work_after_change`: start → task `in_progress`, finish → `done`; logs `start` / `stop` / `finish` in `task_events`. It sets `app.field_work`, the only way `task_before_change` lets the status change (the planner still gets "The status follows the work in the field").
- **App**: `src/data/work.ts` (startWork, stopWork, listSessions, myOpenSession, workedMinutes), `src/lib/location.ts` (watchLocation, getFix 20 s, mapLink). `src/pages/field/FieldTask.tsx` (task screen: location card, Start / Continue work, no-location choice, `RunCard` live clock, stop sheet, done card) and `WorkTimes.tsx` (starts and stops with time, accuracy, map link, total; also in the planner's `TaskPanel`). `TodayPage`: running card on top, unfinished tasks from earlier days (`listMyEarlierOpenTasks`), sessions saved with the list. `TasksPage`: "Working since 08:12 · 3 h" / "On a break" on in-progress cards, refresh every minute.
- Needs internet; without it the buttons say so (offline sending is phase 16).
- Tested live: 27 rule checks with 3 temporary accounts, and the screens; all deleted, counter reset.

## Network data (phase 6, built and loaded 2026-12-08)
- **Database** (migration `20261208120000_network_data`): feeders and transformers stay in `lookup_options` (the Lists); new `feeder_details` (number, area, needs_check), `transformer_details` (code, capacity, type, origin, serial, pole, place, qualified, supply, protections, cable, notes, lat/lng, raw, needs_check), `customers` (transformer, group code, regular/encroachment, name, account, meter, phone, category, lat/lng, raw, needs_check), `network_loads`, `network_questions`, view `network_counts`. Read by admin, planner, manager, office, control, engineer; written only by the administrator (the developers' loader). Supervisors will see their task's customers in phase 12.
- **Loaded from `My Places.kmz`** (East Baqubah) with a parser and a loader kept outside the repo (the file has names and phones and is git-ignored), run as a temporary administrator account that is deleted after. 36 feeders, 969 transformers (one empty point skipped; one transformer that was in the file twice at the same place loaded once), 32,287 customers. **41 transformers marked** (numbers used twice: folders 21-23 hold T 20/21/22). Questions in `network_questions`.
- **App**: `src/data/network.ts`; `/network` (`src/pages/network/NetworkPage.tsx`, admin and planner): area, counts, questions for the engineer with status, the file loaded. Lists → a transformer shows `TransformerCard` (details, map link, customer counts).
- **1,000-row limit**: the database answers at most 1,000 rows per request; with 969 transformers the lists passed it. Both apps now read lists page by page (`readAll` in `src/data/supabase.ts`; the mini form reads each kind separately). Any new list that can grow past 1,000 must use `readAll`.

## Commands
- `npm install` · `npm run dev` (local) · `npm run build` (typecheck + build to `dist/`) · `npm run typecheck` · `npm test` (vitest).
- Vercel: framework Vite, build `npm run build`, output `dist`; `vercel.json` sends every address to `index.html` so links like `/tasks` work.
