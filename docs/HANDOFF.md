# HANDOFF — start here if you are a new agent (or a new Claude account)

Written 2026-12-11 when Dara moved this project to another Claude account. It tells a new agent everything needed to carry
on **exactly the way the work has been done so far**. Read in this order:

1. `CLAUDE.md` — the rules, how Dara works, which model, where we are (short).
2. **This file** — accounts, tools, how each kind of work is done, the full status, what is next.
3. `MEMORY.md` — traps and lessons (read all of it once; it saves hours).
4. `REFINING-AND-IMPROVING.md` — Dara's corrections; run its *Check before you answer* list before every reply.
5. `PLAN.md` — the 30 phases, their status and artifacts, Dara's instructions, the build log.
6. `docs/system/*.md` — how each built part works (open the one you are working on).
7. `docs/contract.md`, `docs/brand.md`, `docs/decisions.md` — when needed.

> This repository is handed to the client. Never write prices, contract money, passwords, keys, the team code or personal
> contact details in any file. Memory notes that lived in the old Claude account are **not** available in the new one: everything
> that matters is in these files.

---

## 1. What the project is
**Meter Ops** — a smart-meter operations system for **Nawafith Alemaar** (نوافذ الإعمار), an electricity distribution company
in Baqubah, Diyala, Iraq. Flow of a meter: **planner makes a task → field supervisor installs meters (phone) → office reviews →
control room registers in HEXING by Excel → communication check → repair tickets → dashboards**. Built by Dara (the developer;
the agent works for him). First version due **1 January 2027** (contract summary: `docs/contract.md`).

Two apps share **one** database:

| | Full app (this repo) | Mini form (temporary) |
|---|---|---|
| GitHub | `dara01x/meter-ops` | `dara01x/smart-meter-ops` |
| Live | https://meter-ops-alpha.vercel.app | https://smart-meter-ops.vercel.app |
| Tech | Vite + React + TypeScript + Tailwind, PWA | one plain JS file (`app.js`) + `style.css`, built with esbuild (`npm run build` → `dist/`) |
| Status | being built phase by phase | **in daily use** by the field supervisors and Omed (office reviewer) until phase 17 moves its records |
| Deploy | Vercel, on every push to `main` | Vercel, on every push to `main` |

**Database:** Supabase project `smart-meter-ops`, ref `mzpnehnsscveljagzopr`, Frankfurt, **free plan**, in Dara's Supabase
organization. It is the **only** database (no test project — the free plan allows two projects and the other is used by another
of Dara's projects). The Supabase ↔ GitHub link is on for `meter-ops` (branch `main`, folder `.`): **every migration file pushed
to `main` is applied to the live database within a few minutes.** That is why migrations are pushed only after Dara approves.

## 2. Setting up the new account (things Dara or the agent must check first)
- **GitHub:** the session needs both repos (`dara01x/meter-ops`, `dara01x/smart-meter-ops`) with push access. Work on `main`
  (that is how the whole project was done; Dara pushes or says "push").
- **Supabase connector (MCP):** must be connected in the new claude.ai account and authorized for Dara's Supabase organization
  that holds `mzpnehnsscveljagzopr`. During development Dara allowed the Supabase tools without asking ("i gave you the full
  access during development on the database no need for me to accets the edit or sibmits"); remove that before handover.
  In claude.ai → Settings → Connectors → Supabase → tool permissions → "Always allow" stops the per-call prompt.
- **Network hosts the cloud environment must allow:** `mzpnehnsscveljagzopr.supabase.co` (the database), `tiles.openfreemap.org`
  and `server.arcgisonline.com` (map tiles, for map tests), `nawafithalemar.com` / `www.nawafithalemar.com` (the client's website,
  for brand files). npm/GitHub are allowed by default. The two `*.vercel.app` sites were **not** reachable from the old sandbox;
  allow them if live checks are wanted.
- **Node + Supabase from the sandbox:** `fetch` to Supabase from Node may need `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=<proxy CA bundle>`
  (see `MEMORY.md`); Playwright with Chromium is pre-installed in the cloud sandbox (`require('playwright')`).
- **Skills** are in `.claude/skills/` (brainstorming, writing plans, TDD, debugging, verification…). Dara's rules in `CLAUDE.md`
  win over them: work on `main`, no branches/worktrees/PRs, no sub-agents unless he asks.
- The old account's claude.ai **artifact links** in `PLAN.md` may not open from the new account. The approved copies are in
  `docs/artifacts/` (open the HTML files directly). New design pages are published from the new account.

## 3. How Dara works (the most important part)
- He wants **short, plain answers**, main points only, one step at a time, then wait. No long reports.
- Questions go through the **multiple-choice tool** (AskUserQuestion), recommended option first with "(Recommended)". Few
  questions: decide sensible defaults yourself, put them in the design, and let him comment.
- **Before any task, say which model and effort it needs** (see `CLAUDE.md` → *Which model*). If the session is on the other
  model, tell him to switch with `/model` and **wait** for "start". He corrected this twice.
  - Opus, high: design artifacts, database (tables, RLS, triggers, migrations), loading or moving real data, unclear bugs.
  - Sonnet, medium: building screens from an approved design, small mini-form edits, text/layout fixes, notes, live tests.
- **A question is not an instruction.** "How would we…", "why…", "let's talk about it" → explain and wait; change nothing.
- **Every phase / feature:** design artifact → Dara approves → build → live test with temporary accounts → delete test data →
  ask "push now?" (question tool) → push → update the notes. He usually answers "start", "push", "approved, build…".
- When a database change has a side effect on the mini form (it is in daily use), **say so before** building. In phase 14 the
  trigger started making every mini-form record "in review" with the server's time; Dara asked "why did you change the mini app?"
  and chose to keep it — but he wanted to be told first.
- Client-facing material: no prices, no build durations. Never name the team code anywhere.

## 4. Status on 2026-12-11

### Full app — phases (details in `PLAN.md` §6, how each works in `docs/system/`)
| Phases | State |
|---|---|
| 1-11, 13, 14 (+15 photos inside 14) | **done and live** (shell, sign-in, 7 roles, users, lists, network data, network browse, map, tasks, assign board, field install + today, start/stop work, installation form with barcode scan and photos) |
| 12 Field task detail (map + house list) | on hold: needs the house → transformer link (engineer's question 9) |
| **16 Offline outbox** | approved; database live; screens built, tested live and pushed 2026-12-11 (Background Sync not built; see `docs/system/field-app.md`) |
| 17 Move the mini form's records | skipped 2026-12-11 (nothing to move: one shared table) |
| **18-20 Office review** | done 2026-12-11 (database, reviewer screens, supervisor fix flow; see `docs/system/review.md`) |
| **21 HEXING file** | done 2026-12-11 (see `docs/system/hexing.md`; waiting for HEXING's template) |
| **22 HEXING result** | done 2026-12-12 (see `docs/system/hexing.md`) |
| **23 Control room (Meters page)** | done 2026-12-12 (see `docs/system/control-room.md`) |
| **24 Control room: last update, outdated, map** | done 2026-12-12 (see `docs/system/control-room.md`) |
| **25 Tickets: open and assign** | done 2026-12-12 (see `docs/system/tickets.md`; no real engineer account yet) |
| **26 Tickets: work, check, close, reopen** | done 2026-12-12 (see `docs/system/tickets.md`) |
| **27 Meter stock** | done 2026-12-12 (see `docs/system/stock.md`; waiting for the company's starting list of meters) |
| **28 Dashboards 1** | done 2026-12-12 (see `docs/system/dashboards.md`) |
| **29 Dashboards 2** | done 2026-12-12 (see `docs/system/dashboards.md`) |
| 30 | planned (final testing) |

### Mini form — client edits (all live; details `docs/system/mini-form.md`)
Auto installation numbers `INS-0001…`, seal/coupon photos, view-only account (`viewer`), office edits details, new look,
Previous/Next in the record window, technician name (required), top seal before bottom seal, number keypads, and on 2026-12-11
**encroachment payments** (below).

### Encroachment payments (تجاوزات) — finished 2026-12-11
Client's request: customers on encroachment (no account) pay for the meter in full, or in 2 or 3 instalments (amounts are in the
admin's Lists page, not in these notes). Built in the **mini form** (the full app gets it in phase 17).
- Supervisor's form: switch *Encroachment customer* → account optional, customer name + phone (07XXXXXXXXX) required, plan
  chooser with dates, confirm "I received the first payment", optional receipt number. These records **do not go to Omed's
  review** (his Records page leaves them out; the `viewer` still sees them with a badge).
- New role **`payments`** (one employee): a *Payments* tab — counts (all / still owes / overdue / paid in full), received and
  left to collect, search, team and plan filters, Excel, each customer's instalments, *Record payment* (date, receipt, note),
  *Cancel this payment* (with reason), history, installation photos. Admin sees the tab too, and edits the plan amounts in Lists.
- Database: migration `20261211090000_encroachment_payments` (live). Design copy: `docs/artifacts/mini-encroachment-payments.html`.
- Choices Dara accepted: later instalments monthly from the install date; amounts kept in `encroachment_plans`; the viewer sees
  them; no SMS / printed receipts. The client's rounding question on the 3-instalment total: Dara said **ignore it**.
- **Account:** `temp payment manager` (role `payments`) was made 2026-12-11 (temporary password given to Dara, not stored). For another employee: sign up through the mini form (team code), then
  `update public.profiles set role = 'payments' where email = '…';` — or create it with a script like `scripts/dev/temp-accounts.mjs` and set the role by SQL.

### Phase 16 (approved 2026-12-11; done and pushed)
Work without internet in the full app's field screens: the task, its transformers and nearby customers are kept on the phone when
opened online; Start/Stop work and installations (with photos) are saved in an **outbox** (IndexedDB) and sent by themselves, in
order, when the internet returns (also on app open and every 30 s; Background Sync on Android); ids are made on the phone so a
resend never duplicates; a record the database refuses stays on the phone as "needs a fix" with the reason. Planned database
change (Opus): `captured_at` on installations; accept the phone's time for late Start/Stop up to 3 days, marked "sent late";
a `form_task_customers` function for the task's area. The mini form stays online-only.

### Open questions with others
- **Engineer (network data):** 9 questions on the Network page; **question 9 — the customer → transformer link in the KMZ is
  wrong** (positions are right). The map hides the link; Browse shows a note. The answer decides phase 12.
- Supervisors see a placeholder on the Map page (only admin/planner/office have the map). Dara asked why and was told it was a
  choice; he did not ask to change it.

## 5. What to do next (in order, unless Dara says otherwise)
1. Phase 17 (Opus, high).
2. Phase 17 — move the mini form's records into the full app's structure (Opus; real data; additive until then).
3. Phases 18-24 (office review in the full app, HEXING Excel, control room), then 25-30.
4. Phase 12 when the engineer answers question 9.
Keep the contract milestones in mind (Block B 21 Dec, C 28 Dec, D 1 Jan).

## 6. How each kind of work is done (recipes)
- **Design page (artifact):** see `docs/artifacts/kit/README.md`. Arabic first with an English switch, phone and computer, the
  brand from `docs/brand.md`, made-up sample data, a side note per screen, *How it works / Data / Not now*, one closing question.
- **Database change:** write `supabase/migrations/YYYYMMDDHHMMSS_name.sql` (additive only; RLS on every table; `revoke all … from
  anon, authenticated` on new tables, then grant exactly what is needed; helpers in schema `private` with `security definer` and
  `set search_path = ''`; public wrappers `security invoker`). Test it with the SQL tool inside `begin; … rollback;` with a
  `do` block that switches users (`scripts/dev/README.md`). Commit, ask Dara "push now?", push, check
  `select version, name from supabase_migrations.schema_migrations order by version desc limit 3;` until it appears, then run the
  security advisor (the only allowed warning: leaked-password protection is off).
- **Screens (full app):** all database calls in `src/data/`; strings in `src/i18n/strings.ts` (Arabic + English); Tailwind
  theme colours only; `npm run build` and `npm test` must pass; check phone (Pixel 7) and computer with Playwright.
- **Mini form:** edit `app.js` (words in the `T` object, `en` and `ar`) and `style.css`; `npm run build`; serve `dist/` and test
  with Playwright; keep its look (navy/gold, Rudaw/Poppins, cards).
- **Live test:** temporary `tmp-…` accounts through the normal sign-up (`scripts/dev/temp-accounts.mjs`), roles set by SQL,
  everything deleted after, counters reset, counts checked (`scripts/dev/README.md`).
- **Notes:** at the end of every step update `CLAUDE.md` (*Where we are now*, Dara's words, latest decisions), `PLAN.md` (status +
  build log), `docs/decisions.md`, the part's `docs/system/*.md`, `MEMORY.md`, `REFINING-AND-IMPROVING.md`.
