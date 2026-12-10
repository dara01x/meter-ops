# MEMORY — what the agent has learned on this project

**Read this file at the start of every session, after `CLAUDE.md`. Update it yourself, in the same step, whenever one of these happens:**
- **Change:** something important changed (database schema, deploy, accounts or hosts, a contract term, a rule from Dara).
- **Mistake:** you or the app got something wrong, or Dara corrected you.
- **Fix:** something took more than one try, or the cause was not obvious.
- **Lesson:** a trap, a surprise, a tool quirk that the next agent would hit again.

How to write an entry (newest at the top of each section, plain and short, 2-4 lines):
`- YYYY-MM-DD · what happened · why · what to do next time`
Rules: never write passwords, keys, the team code, prices or personal contact details. If an old entry is no longer true, fix or
delete it (a wrong memory is worse than none). Do not repeat what `CLAUDE.md` already says; point to it. If an entry becomes a
permanent rule of the project, move it into `CLAUDE.md` and leave a one-line pointer here.

---

## Changes (important things that changed)
- 2026-12-01 · The design rule changed: **modern like Gulsher** (rounded, soft colour, shadows), not the website's flat sharp style; Arabic font **Rudaw** instead of IBM Plex Sans Arabic. `docs/brand.md` rewritten. The app still has the old look until Dara approves artifact v4.
- 2026-12-01 · Dara chose to build on the **one existing Supabase project** (no test project: the free plan allows 2 active projects on his account and both are used; the other is `deutschland-boutique`). He also chose to **connect GitHub to Supabase** so migration files in `meter-ops` apply on push. Consequences are in `CLAUDE.md` (additive changes only until phase 17; push a migration only after Dara approves). `supabase/config.jsonc` was made with the Supabase CLI (new format; `auto_expose_new_tables` set to false). If the dashboard's GitHub link asks for `config.toml` instead, regenerate it.
- 2026-12-01 · The design now follows the client's website (navy `#051e39`, gold `#d49836`, IBM Plex Sans Arabic with Poppins for English, flat and sharp corners). Details in `docs/brand.md`. The mini form keeps its plain look.
- 2026-12-01 · New repository `meter-ops` for the full app. The mini form stays in `smart-meter-ops` (live) until the supervisors move over.
- 2026-12-01 · The sandbox's network allow list now includes the Supabase project host and the client's website host. Any other host (including the website's spelling with two l's, `nawafithallemar.com`, used in its own links) is blocked until Dara approves adding it.
- 2026-11-30 · Contract final form: first version ready 1 January 2027; one month free defect fixing; payment in the way the client prefers; **no termination/liability article on purpose** (Dara removed it); the client hands over data and explains how they operate; the pilot is not a milestone. Do not add them back unasked.
- 2026-11-30 · Mini form went live with sign-up locked by a team code (stored in the database, not in code). Supabase "Confirm email" is off.

## Mistakes and fixes
- 2026-12-04 · Removing a CSS rule with a regex also matched a longer selector (`[dir=rtl] .side::after`) and left `[dir=rtl] ` stuck to the next rule, so `.brand` styling applied only in Arabic. After any regex edit of CSS, grep for a dangling selector prefix and screenshot both languages.
- 2026-12-01 · My first sign-in page drew two copies of the form (one for computer, one for phone): duplicate ids, and a password manager sees two email boxes. Found by the end-to-end test. **Build one form whose classes change at `md`** (Gulsher does the same).
- 2026-12-01 · I copied the client website's flat, sharp style too literally and the result looked old. Take the client's colours and logo, but the *layout style* from Dara's own modern projects (`gulsher-hr`), unless Dara says otherwise.
- 2026-11-30 · Test accounts, records and photos are easy to leave behind. Always delete them after a test and check the counts are zero (`installations`, `storage.objects`, `auth.users`, `pg_policies like 'tmp%'`).
- 2026-11-30 · A test passed too early because an old error message was still on screen. Wait for the element of the *next* screen, not for "an error exists".
- 2026-11-30 · A first test of the "approve" button looked like a failure; it was only a slow answer through the sandbox proxy. Wait for the changed element (e.g. the chip text) instead of a fixed pause, and check the database before blaming the code.
- 2026-11-30 · Photos could not be deleted with SQL. See *Lessons* (storage).

## Lessons (traps and tool quirks)
- **Icons inside buttons need a size:** an SVG with no width grows to fill its box; in a full-width phone button it became a huge circle. Every button style sets `svg{width;height;flex:none}`.
- **Checking a pushed migration:** the connector's `list_migrations` lagged several minutes behind; `select version, name from supabase_migrations.schema_migrations` showed it at once. Check the change itself too (constraint, function). Test a migration first inside `begin; … rollback;` with `execute_sql`.
- **Data changes are not migrations:** one-off updates (e.g. giving Dara the admin role) are run with `execute_sql` and logged in `PLAN.md`, not written as migration files (a file would hard-code an id and run again on a new database).
- **Class name clashes in artifacts:** a new `.me` step card picked up the sidebar's `.me{display:flex}` and broke. Give new parts their own names, and check every new block in the screenshot.
- **Supabase Auth callback:** don't call Supabase inside `onAuthStateChange`'s callback (it can lock up); defer with `setTimeout(…, 0)` (done in `session.tsx`).
- **Testing sign-in on the live database:** make a temporary account through the app's own *New account* (needs the team code), use an address starting with `tmp-`, and delete it afterwards with `delete from auth.users where email = …` (its `profiles` row goes with it). Check `test_users_left = 0`.
- **Dark mode and drop-down lists:** when the viewer's device is in dark mode, a native `<select>` opens a dark list while our text colour stays dark (Dara: "the list colors are dark and the text are dark also"). The app is light only: `color-scheme: light` on `html` (and on `.app` in artifacts), and options white with ink text.
- **Focus rings on fields inside a box:** when a rounded box shows focus (`:focus-within`), the input inside must have `outline: none`, or a square ring appears inside the rounded one (Dara spotted it on the sign-in artifact). Check focus by clicking a field in the screenshot test.
- **CSS in artifacts:** a rule like `.app button{color:inherit}` beats `.primary{color:#fff}` (more specific), so the sign-in button text vanished on navy. Scope button styles as `.app .primary`, and look at every button in the screenshot before publishing.
- **Typecheck:** `tsconfig.json` includes only `src/` (vite.config.ts uses `node:url`, which needs Node types); the build runs `tsc --noEmit -p . && vite build`.
- **Layout:** a flex child that should fill the height needs `flex-1` (the sidebar ended halfway down the screen until it had it). Check the sidebar reaches the bottom on a tall screen.
- **Playwright on the phone layout:** the hidden computer sidebar is also a `nav`; select the phone tab bar with `nav.grid`.
- **Fonts in the sandbox:** Google Fonts cannot be reached from here, so screenshots show a fallback font; check the real fonts on the live link.
- **Database files:** the live project's four migrations were applied through the Supabase connector and only existed in Supabase's history. On 2026-12-01 they were copied into `supabase/migrations/` (the live team code replaced by a placeholder). From now on every database change is written as a file there **and** applied; the two must always match (`list_migrations` names = file names).
- **Supabase free plan:** a project is paused after about a week without use, there is no daily backup, storage is 1 GB and the database 500 MB. Fine for building; the client's live system needs the paid plan, paid by the client (contract: hosting is theirs).
- **Vercel Hobby plan** is for personal, non-commercial use. The client's live system needs a Pro (or the client's own) account before go-live.
- **Supabase tables:** new projects open new tables to the public API by default. We turned that off and grant on purpose; Row Level Security stays on. Run the security advisor after every change; it must report nothing.
- **Supabase functions:** a helper used inside policies lives in the `private` schema (`alter function ... set schema private`; policies follow it). `security definer` needs `set search_path = ''`.
- **Sign-up errors:** a `before insert` trigger on `auth.users` that raises shows the app only "Database error saving new user". Treat any sign-up error that is not "already registered" as a wrong team code. Users made with "Add user" in the dashboard carry no code and are refused.
- **Storage:** direct `delete from storage.objects` is blocked. To remove files: add a temporary delete policy, delete through the Storage API as a signed-in user (office role to be able to list other folders), then drop the policy.
- **Node in the sandbox:** `fetch` to Supabase needs `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt`. Browser tests (Playwright) work without them.
- **Supabase connector:** it only sees organizations Dara authorized. After a new organization is created, Dara must re-authorize the connector.
- **Supabase SQL tool:** with several statements in one call only the last result is shown; run the checks you need to read one by one.
- **Photos:** shrink in the browser first (about 1280 px, JPEG ~0.72, 60-90 KB each). The free plan has 1 GB of storage: about 40 days at 40 meters a day.
- **The client's website** serves its logo SVGs from `/assets/img/` and its colours as CSS variables in `/assets/css/site.css`; it is a static page, so a changed brand can be re-read from there.
- **Banning a Supabase user:** never set `auth.users.banned_until` to `infinity`: the sign-in service cannot read it and answers "Database error querying schema". Use a far date (`2999-12-31`); then sign-in answers "User is banned" (code `user_banned`). Found in the phase 4 test.
- **Testing rules on the live database:** sign in two temporary accounts with `@supabase/supabase-js` in a Node script (one made admin with `execute_sql`) and check each rule both ways (allowed and refused). Run the script from inside the repo so it finds `node_modules`, and delete it afterwards.
- **Playwright and hidden duplicates:** a page with a computer table and a phone list has every name twice; wait for and click with `:visible` / `visible=true`.
- **Dates beside names in Arabic:** a Latin name next to a date in an Arabic line scrambled the order. Put names in `<bdi>` and write dates as figures (`04/12/2026 14:56`) in their own `<bdi dir="ltr">`.
- **Flex rows with an input and a button:** the input's box needs `min-w-0` and the button `flex-none`, or the button is pushed out of a narrow panel.
- **Connector permission prompts:** the "Allow once" box for Supabase tools comes from claude.ai's connector settings (https://claude.ai/customize/connectors → Supabase → tool permissions → Always allow), not from `.claude/settings.json`; a settings rule did not stop it in this session (3 repos open).
- **Latin names in RTL cards:** don't put `dir="ltr"` on a block name (it aligns left in an Arabic card); wrap the name in `<bdi>` inside the block instead.
- **Pushing a migration in auto mode:** the safety check refused a push that carried a migration even after the phase was approved; ask Dara with the question tool ("push now?") and push after his yes.
- **Code and migration go live at different times:** Vercel deploys the new code in about a minute, the Supabase link applies the migration later (minutes). Code that reads new columns fails in between (e.g. the sign-up team list). Keep that gap short, or make the code tolerate the old database.
- **Supabase connector prompts:** a long test script (many CREATE statements) makes the connector ask Dara to confirm; when he is not watching, the call times out after ~4 minutes and nothing runs. Tell him to watch for the prompt (or set Always allow), then run again.
- **Cascade deletes and history triggers:** a BEFORE DELETE trigger on a child table that looks up its parent finds nothing when the parent is being deleted (cascade) — guard for "parent not found". Cleaning up test data: `set local session_replication_role = replica` inside a transaction skips triggers.
- **Reset counters after tests** so the client's first real record gets number 1 (`alter sequence ... restart with 1`).
- **Sequences are not rolled back:** a test inside `begin … rollback` still uses up sequence numbers (the first live task became T-0002). Reset the sequence after testing.
- **Board columns on a phone:** a default status tab may hide the item a test waits for; wait for any card, then switch tabs.
- **Offline opening:** supabase-js retries a failed request for several seconds; check `navigator.onLine` first and use what the phone saved, or the app sits on the loading screen.
- **Service worker testing:** in Playwright, load the page twice online (the first load only installs the worker), then `context.setOffline(true)` and reload.
- **Letting a trigger-guarded status change through from another trigger:** the function that should be allowed sets `set_config('app.field_work','on', true)` and the guard checks `current_setting('app.field_work', true)`; clients cannot call `set_config` through the API (phase 13, like `app.team_rename` in phase 5).
- **Idempotent insert with a phone-made id:** a BEFORE INSERT trigger that `return null`s when the same id already exists makes a resend quiet (no error, no second row) — the trigger's own checks run before the primary key, so without it a resend fails with the wrong message.
- **Geolocation in Playwright:** `newContext({ geolocation, permissions: ['geolocation'] })` for an allowed location; a context without the permission behaves as refused.
- **Test data needs a feeder and transformer:** the live Lists have only teams until the company's data comes; add `TMP …` items for a test and delete them (and their `list_changes`) after.
- **The company's Google Earth file (`My Places.kmz`, 2026-12-06):** a zip with one 41 MB `doc.kml`. Per feeder folder `NN- name`: `NN-01` HV lines, `NN-02` LV lines, `NN-03` transformer points with full attributes (code in field `unnamed`, e.g. `T 01-01`), `NN-04` HV poles, `NN-05` LV poles. Customers under «مشتركين شرق بعقوبة» → «نظامي شرقية» / «تجاوز», one file per transformer named `14-05` (= `T 14-05`). The network appears 3 times (identical) and Google's «Sightseeing Tour» is in it: use one copy. Column names are cut (shapefile export: «رقم ا?», «النظا»). Read it with Python's ElementTree (`python3 -I`), never with a GIS library download. It holds customers' names and phones: never commit it (`*.kmz`, `*.kml` are git-ignored).
- **Supabase answers at most 1,000 rows per request** (no error, just cut). Loading 969 transformers pushed `lookup_options` past it and the mini form's team list disappeared. Read growing lists page by page (`readAll`) or per kind. Check every list read before loading bulk data.
- **Loading company data without a database password:** add admin-only insert policies, make a temporary account (team-code sign-up, role set by SQL in replica mode), load with supabase-js in batches (1,000 rows), then delete the account. A random password kept in a scratchpad file (mode 600), never typed or saved in the repo.
- **The KMZ's folder numbers are not always the feeder numbers**: جبينات (a separate file) is T 10-xx, المعسكر (folder 10) is T 11-xx, folders 21-23 hold T 20/21/22. Match customers by transformer code, not by folder.
- **A failed bulk load leaves the earlier steps in**: clean up (in replica mode, with `list_changes`) before running it again.
- **Ask before acting on a question (2026-12-09):** Dara asked how to save tokens and I rewrote `CLAUDE.md` without asking. He wanted only a discussion. A question is not an instruction; explain options and wait for a clear "do it".
- **Where the notes live now (2026-12-09):** `CLAUDE.md` is short (rules, how Dara works, where we are); each built part's details are in `docs/system/*.md`, the contract in `docs/contract.md`, the full decision log in `docs/decisions.md`. Open the right `docs/system` file before working on a part.
- **A page number must belong to its filter (2026-12-09):** in a "show more" list, resetting the page in a separate effect lets one render ask for the old page with the new filter (database error 416). Keep the page together with the filter it was asked for (`sig` in `BrowseNetwork.tsx`). Test it by loading several pages, then typing a search.
- **Check data on a map before trusting a link (2026-12-09):** the phase 6 load linked customers to transformers by their folder number, and it looked fine in lists. On the map, customers sat 1-4 km from "their" transformer. A quick distance check (customer to its linked point) would have caught it at load time. Do it for any location link.
- **MapLibre makes its container `position: relative`** (its CSS loads after Tailwind), so a map div with `absolute inset-0` collapses to 0 height. Put the map div inside a positioned box.
- **Headless screenshots of WebGL lie (2026-12-09):** Chromium headless showed grey blank patches on the map that were not there (`gl.readPixels` gave the right colour). Don't "fix" what only a screenshot shows; check the pixel. An hour went into this.
- **A stale `dist/`:** `vite preview` serves the last build; files in `public/` (like `sw.js`) change only after `npm run build`.
- **Applying a migration's functions for testing before the push:** write it with `create or replace` so the GitHub link can run the file again later without failing.
- **A flex column that scrolls squashes its children (2026-12-10):** in a `flex-col overflow-auto` panel, cards shrink once the content is taller than the panel (the running-work card became a thin strip). Add `[&>*]:shrink-0`.
- **Testing a barcode scanner:** a fake camera (canvas stream) works; draw the barcode on a white/light picture, because ZXing fails on a flat dark-grey one. Check with `bwip-js` + `@zxing/library` in node before blaming the app.
- **Database tests that need a started task:** create the task, set the supervisor, then `set_config('app.field_work','on',true)` before setting `in_progress`; `session_replication_role` is not allowed in the SQL tool. Reset `private.task_code_seq` afterwards (`setval(..., 1, false)`).
