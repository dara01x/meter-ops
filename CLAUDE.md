# Meter Ops — Claude Context

Read this file first, then **`docs/HANDOFF.md`** (accounts, tools, full status, recipes — written when the project moved to a new Claude account on 2026-12-11), `MEMORY.md` (mistakes and lessons) and `REFINING-AND-IMPROVING.md` (Dara's corrections). Open `PLAN.md` and the other files in `docs/` when the task needs them.

Smart Meter Operations System for **Nawafith Alemaar** (electricity distribution, Baqubah, Diyala, Iraq): **plan → install in the field → office review → HEXING by Excel → communication check → repair tickets**. Built by Dara for the client's planners, field supervisors, office reviewers, control room, engineers and managers.

> This repository is handed to the client. Never write prices, contract money, passwords, keys, the team code or personal contact details here.

## How Dara works
- Plain, simple language. **Short answers**, main points only. One step at a time, then wait.
- **End every task with four short lines:** what I did · what Dara should do now · change the model or not (which one, which effort) · what I will do after he says "start".
- Questions through the multiple-choice tool (AskUserQuestion), recommended option first with "(Recommended)". If he answers in words, that is the answer.
- Few questions: decide the best option yourself and let him comment. Don't ask what you can find out.
- **Every phase:** design artifact first → Dara approves → build → test live with temporary accounts → delete test data → push → update the notes.
- Push only when Dara says so, and **never push a migration file he has not approved** (the GitHub link applies it to the live database).
- Client-facing material: no prices, no build durations.
- A question ("how would we…", "why…") gets an answer, not a change. Tell Dara **before** building if a database change affects the mini form (it is in daily use).
- Save tokens: short screenshots, reuse scripts (`scripts/dev/`, `docs/artifacts/kit/`), keep these notes short. Sessions open only `meter-ops` and `smart-meter-ops`.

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
| How each built part works | `docs/system/*.md` (app-shell, users-and-lists, tasks, field-app, network, map, mini-form, review, hexing, control-room, tickets, stock, dashboards) |
| Plan, phase table, build log | `PLAN.md` |
| Start here (new agent / new account) | `docs/HANDOFF.md` |
| Design-page kit · test helpers | `docs/artifacts/kit/README.md` · `scripts/dev/README.md` |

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
- **Built, tested live (test data deleted) and pushed:** phases 1-11, 13-16, 18-29 (17 skipped: both apps already share `installations`). Shell, sign-in, 9 roles (7 + payments officer and viewer, phase 31), users, lists, network, map, tasks, assign board, field app (start/stop, install form with barcode and photos, offline outbox; **not done:** sending with the app closed), office review (return, fix, accept), HEXING Excel out / result in (waiting for HEXING's template), control room Meters page (4 statuses, communication, issues, outdated, map), tickets, stock, dashboards (5 tabs, Excel). How each works: `docs/system/*.md`.
- **Network:** East Baqubah loaded from the engineer's KMZ (36 feeders, 969 transformers, 32,287 customers); 9 questions wait for the engineer (no longer shown on the Network page, 2026-12-17). **Question 9: the customer → transformer link in the file is wrong** (positions are right); the map hides it, Browse shows a note. Phase 12 waits for it.
- **Mini form:** in daily use; client edits applied one by one (see `docs/system/mini-form.md`). Omed is the reviewer (`office`). **2026-12-13:** seal numbers (typed, required) + Omed's seals sheet (.xlsx); 542 old seal numbers read from photos, marked for Omed to check. Omed can turn older records into تجاوز (plan, first due date, first payment); they then show in Payments (Omed converted 8 the same day). The form keeps typed values across tabs and refreshes. تجاوز phone optional, added later by Omed or the payments officer.
- **Encroachment payments (mini form):** done and pushed 2026-12-11 (database + screens, tested live, test data deleted). A payments account exists (`temp payment manager`, made 2026-12-11 with a temporary password given to Dara); the real employee's account can be made the same way. **2026-12-12:** encroachment records now go to Omed for review (payment parts hidden from him) and, once accepted, into HEXING files.
- **Phase 30 (final testing):** run 2026-12-13, test data deleted. All 10 contract items work; report + Arabic client checklist: https://claude.ai/artifact/LxM58XyBVcAm2LTn7hEX1D (copy `docs/artifacts/phase-30-report/`). Fixed: meters map zoom ignores far GPS points. Dashboard "% of target" fixed and live (migration `20261213100000_dash_target_on_tasks`). Unused table rights (TRUNCATE, REFERENCES, TRIGGER, MAINTAIN) removed from signed-out and signed-in users: migration `20261213120000_revoke_unused_table_rights` live. The 4 unbuilt menu pages (Teams, My records, Records, Settings) hidden from the menus (`src/app/roles.ts`; page entries kept for later), live. **Later:** mini-form data clean-up (feeder spellings, bad GPS), at the move to the app.
- **2026-12-14/16:** Simple step pages for Dara to explain the system to the client: Step 1 · Plan https://claude.ai/artifact/9V3dZGd7egb6uWHGHnQNre, Step 2 · Install https://claude.ai/artifact/SnLcHpwCJeNEJLc1D6wYed, Step 3 · Review https://claude.ai/artifact/85YXE1qfMtufE3kJ9bStqY, Step 4 · HEXING https://claude.ai/artifact/Fatdr5yLRLfbcvHcnGrgN9, Step 5 · Check https://claude.ai/artifact/662jd3uKZ2rgaNsjL4Dz4Y, Step 6 · Repair https://claude.ai/artifact/Xzsxb88SneTrFY8t6mVLZG (screens only; all 6 done). Mini form: numbers in Omed's tables now line up (equal-width digits), live. Omed can delete a record forever with a reason: live (migration `20261216140000_mini_form_delete_installation`), tested live, test data deleted. Omed's Records list now reads all records in pages of 1,000 (live).
- **Admin adds users and teams (2026-12-16):** built and tested; full app sign-in only; Users page: Add user (9 roles, password chosen by the admin), admin uploads anyone's photo; teams with their members are managed only on the Lists page (moved there 2026-12-16). Migration `20261216200000_admin_add_users` live ("Push to main"); tested live with a temporary account (added, signed in, photo), test data deleted, advisor clean. See `docs/system/users-and-lists.md`.
- **Phase 31 (mini form features in the full app):** design approved 2026-12-16. Part 1 (field form: seal numbers, encroachment switch; fix screen seals) and part 2 (Omed: seals, Edit, Excel, seals sheet, make encroachment, delete) built, tested live, pushed 2026-12-17. Part 3 (payments role and page, plan amounts on Lists) pushed 2026-12-17. Part 4 (viewer: read-only Records page) built and tested 2026-12-17. **Phase 31 done** once pushed.
- **Demo accounts (2026-12-16, for Dara to try the app live):** `demo-planner`, `demo-supervisor` (Team 01), `demo-reviewer` (office), `demo-control`, `demo-engineer`, `demo-manager`, `demo-payments`, `demo-viewer`, `demo-admin` `@example.com`, one temporary password given to Dara in chat. **Delete them and anything they made before handover.**
- **Client edits 2026-12-20/21 (full app, live):** list filters survive a refresh; HEXING "Delete (n)"; delete never blocks (warns, erases repairs/checks too); task form picks the team; manager gets Home, full Payments, Tasks, HEXING, Tickets, Network. **On hold:** planner sees "1 / 20 installed" and the task ends by itself at 20/20 (waiting for the engineer).
- **Next:** Dara asks the client the step questions; phase 31 done (all mini form features in the full app, live 2026-12-17). Dara gives the full app to the client first and collects their edits; the switch day is planned after that; then the handover week. 12 on hold. Still asked of the company: HEXING's import template, a real result file, a real communication report, the starting list of meters for stock.

## Instructions from Dara (word for word, newest first)
- 2026-12-21 · New request from the engineers: a **Bill collector** role (جابي; Dara 2026-12-21: "rename him to bill colecter") who surveys each house before the install team (location; has ميزانية? no → تجاوز; meter matches coupon? مطابق / غير مطابق; then نظامي/غير نظامي, cable single/three, meter single/three/CT; comment; coloured point on the map; no account number, no photos). "before you start designing it, I want you to design a easy to understand and direct diagram of what they have explained and what we will build" → diagram https://claude.ai/artifact/LZxXbxGWLvuXcJPued4xLZ (board "How it works"); screens wait for his OK. Purpose (engineers, via Dara): "the point of this is to enter all of the houses to the system, whether they are قانوني or not قانوني" (not on the diagram).
- 2026-12-21 · Edit 3: Omed's delete → he has it (reviewer); Dara told him. Edit 4: "he asked that the payment role should be added to the manager role … the manager should have all of the capiblites of the payment role, and also have the home screen to it as wrll … the manager role doe snot have enoguh cabapilites" → Home + full Payments, and to see: "Tasks (Recommended),Tickets (Recommended),HEXING files (Recommended),Network" (migration `20261221100000_manager_payments`); "Push to main" (live).
- 2026-12-21 · Engineer's edit 2: "when making a task i should be able to select the team in there, notmaking the task then sending it then i have to choose the team" → "yes build it": new-task form step 4 "Who does it" (supervisors grouped by team, tasks that day; optional); one save creates and assigns. Screens only; tested live with demo-planner, test task deleted, counter reset; "Push to main" (live).
- 2026-12-21 · Engineer's edits (full app), via Dara: "for the planner role, when sending a task to a team, it should show that the supervisor have \"connected\" the meter … and has completed it. for example if 20 tasks had been send, it should show one is done" · "when reaching the task for example comleting 20 out of 20 it should end not the supervisor ended" → understood as: planner sees "1 / 20 installed" on each task; the task ends by itself at 20/20 (supervisor may still finish early). **On hold:** "keep that on hold … i wma waiting unto he answeres".
- 2026-12-20 · Client could not delete test meter INS-0413 (it had a ticket, issues, checks). "no what if this scenario really happens , how should teh user be able to delete it" → suggested; "yes build it" + "but make sure to give the user a warning not to block it just a waring so he lnows what he is doing" → a meter can always be erased (with its tickets, issues, checks, HEXING lines/results; stock keeps its moves without the link); the delete window lists what goes and warns first (migration `20261220120000_delete_with_repairs`); "Push to main" (live).
- 2026-12-20 · Client edits (full app): "he tried adding some test meter to the hexing and try to remove it but there was no remove option" → first built as "Leave out"; Dara: "for hexing no need for a leavout button just. astaight delete button" → "Erase the record everywhere": HEXING Ready → tick → "Delete (n)" erases the records (migration `20261220100000_hexing_delete`); "Push to main" (live). "whenever the user selects a filter let's say for example today , and refreshes the filter reset" → filters kept through a refresh on every list page (this browser tab only).
- 2026-12-18 · Supabase over-quota email: "ignore that for now, i will just tell them to update to the pro plan". "one of the engineers asked about which transformer did you mean … He wanted to inspect it himself." → Excel for the engineer (all 76 customer groups: linked transformer, distance, nearest transformer, map links), not in the repo.
- 2026-12-17 · "REMOVE THESE FROM THE APP: Questions for the engineer" → removed from the Network page (the questions stay in the database); "Push to main" (live).
- 2026-12-17 · "you said earleri that there are some phases that are not done" → listed; going through them one by one. Phase 12: "i asked the engineer, let's put this on hold for now and move to the other one". Hidden pages: "Yes as suggested" → built (supervisor My records, manager Records); "Push to main" (migration `20261217100000_manager_reads_records` live). Sending with the app closed: "Leave as is", then after the safe way was explained "Keep as is" (build only if the client complains). Company files: request written in Arabic for Dara to send. Mini form spelling clean-up: prepared and tested (363 records, `scripts/dev/mini-spelling-cleanup.sql`), "leave this for now" (not run).
- 2026-12-17 · "no i first have to give the app to the client, and see what edits they have" → switch planning waits for the client's edits. Parts 3 and 4 went "Push to main" (live).
- 2026-12-16 · "what now?" → what is left; "ok start" → phase 31 design https://claude.ai/artifact/65uMpyAS1rtbbBo6dZ7VRQ (copy `docs/artifacts/phase-31-mini-features.html`), → "Approved with viewer". Database check: one gap; migration `20261216220000_resend_seal_numbers` (supervisor's fix may correct seal numbers) tested in a rolled-back transaction, "Push to main" (live, advisor clean). "Start on Sonnet" → part 1 (field form seals + encroachment) built and tested live; "Clean up and push" → test data deleted, migration `20261217000000_app_encroachment_no_account` pushed. "Start part 2" → built, tested live; "Clean up and push". "Start part 3" → built, tested live, test data deleted, "Push to main". "Start part 4" → built, tested live, account deleted.
- 2026-12-16 · "also - Make the sidebar able to collapse" → done, "Push to main" (live).
- 2026-12-16 · [screenshot of the section cards] "Do we need to list in what phase these section were made? if not remove it from these cards" → not needed; removed, "Push to main" (live).
- 2026-12-16 · [screenshot of the journey and "Your part" cards] "Remove these two fields for all users they are not nesseracry." → removed from the home page, "Push to main" (live).
- 2026-12-16 · "make the admin able to uplade profile picture for the employees as well in their profile" → added to the build below.
- 2026-12-16 · "remove signing up from the large app, and make the admin able to add users" + design comments ("Remove this as well", "make this a dropdown list", "don't make this the temporary password just the password that the user will make") + "i think we should make the admin able also to add teams and their members" → design https://claude.ai/artifact/9H5Ci1Tub6JTFGGYWmKtTW → "Approved build it" → built → "Push to main" (live). 2026-12-16 · "i just noticed we have the team feature in the users page and in the lists page, move it from the users page to the list page" → done, "Push to main" (live).
- 2026-12-16 · "who is the user who can make accounts and teams ?" → the admin (Users, Lists → Teams). "give me a complete list of all the roles in the app and a demo account for each one" → 9 roles listed; demo-payments and demo-viewer added; "make one for admin too" → demo-admin added.
- 2026-12-16 · "Can you give me the link to the app and and a user to i can check it my self live" → 6 demo accounts, one per role.
- 2026-12-16 · "did you add the edits and the stuff they added for the mini app to this?" → no, mini form only; "yes add it, then do step 3" → phase 31 in `PLAN.md`.
- 2026-12-16 · "what are the transformers and the networks and the other stuff that we are choosing?" → explained (substation → feeder → transformer → houses). "Okay, I think I understand what the step 1 is. So let's move to the other one." → Step 2 page.
- 2026-12-16 · Step pages: "It is too much details and hard to understand. Can you make it just the main point and what that is and what we will do? And when we reach a phase that you have a question, please tell me so I can ask the client." → then "you're doing too much words. I just want to see the screens of what will it happen." → each step page = the screens in order, a 3-5 word caption each, and the client question if any.
- 2026-12-16 · "what is that fix for" (1,000-row limit) → explained; "yes" → built; "Push to main".
- 2026-12-16 · "also make omed able to delete installations" → "Erase it forever", "Any, reason required (Recommended)", design approved ("Approved build it"), "Push to main".
- 2026-12-16 · Client photo: "although these numbers are the same a ount it seems like some numbers are less than other becuse they are not the same scale, how can we fix this and show me in an artifact befor you built" → "Build option A", "Push to main".
- 2026-12-14 · "no i meant a explainer for each step and make it simpler to understnad and get so i can explain to the client" → Step 1 page.
- 2026-12-13 · "Push to main" (rights migration) → live. "Hide them now" (the 4 "coming soon" pages).
- 2026-12-13 · "Push to main" (target migration) → live. "Remove permissions" → migration written and tested.
- 2026-12-13 · "what is this fix and why do we need it" → explained; "fix" → dashboard target migration written and tested.
- 2026-12-13 · Phase 30: "Start" (test run).
- 2026-12-13 · Phase 30: "Start phase 30" (design) → "Approved with checklist".
- 2026-12-13 · "some تجاوزات the phone number was not entered… I think we should make the phone number optional for the تجاوزات form, and if they want, they can add it later in the edit feature. What do you think?" → "Omed + payments officer (Recommended)", "Push to main" (migration).
- 2026-12-13 · "WHEN THEY ENTRED THE NUMBERS AND FIEKD IN THE FIRST TAB AND THEN SWITCH TO THE MYB RECORDS TAB AND THEN CAME BACK TO THE OTHER TABM THEIR INPUT AND THE THINGS THEY FILL ARE GONE ONLY THE IMAGES ARE LEFT" → "START" (on Opus), "Run cleanup again".
- 2026-12-13 · "before we made these features, a lot of houses or meters were already entered in the app. So add the option for OMED to edit those previous ones and be able to add the تجاوزات feature and enter the details. And those meters or houses, as we did earlier, will be shown in the payments account that we did." → "Omed picks it (Recommended)", "Omed says per house (Recommended)", due dates: "Omed chooses it"; "Push" (migration).
- 2026-12-13 · "add a feature to omed's account to export the meters they took as a excel file like this one and these selected coloumns" · "the supervisor is saying no need for the block one, but for the numbers of top and bottom they need it as well as adsdding a new feild number with the image to enter the number so we agree on that, but how will we get the numbers of the previews ones?" → "I read the photos", "Whatever is on screen", "Push to main" (migration).
- 2026-12-12 · Phases 28-29: each went "Start" (design) → "Phase 28/29 approved" → "Push to main" (database) → "Start" (screens) → "Push to main" (stayed on Opus).
- 2026-12-12 · Phases 25-27: each went "Start" (design) → approved → "Start" (database) → "Push to main" → "Start" (screens) → cleanup ("Run cleanup again") → "Push to main" (stayed on Opus).
- 2026-12-12 · "right now the encharmst forms are not being send to omeds account that is becasue i said dont send tohem to him but what i meant is that the thing should still goto omed, but the payment details would not appear to him, ask question before you do the change" → asked 3 questions (review like normal, hide payment parts only, include in HEXING: all "Recommended"), built, "Push to main".
- 2026-12-11/12 · Phases 21-24: each went "Start" (design) → approved → "Start" (database) → "Push to main" → "Start" (screens) → "Push to main" (stayed on Opus). Phase 21 open points taken as suggested: encroachment meters left out (changed 2026-12-12), best-guess columns until HEXING's template arrives.
- 2026-12-11 · "This is way too long. I told you to make it short and simple." · "This is a lot of long and confused text. Just tell me the main point" → answers in a few bullet lines only.
- 2026-12-11 · Phase 17: "What do you recommend?" → checked read-only: nothing to move; skipped.
- 2026-12-11 · "No, I don't want in any way anything that we do right now to affect the mini phone, because the entire company stuff is running on the mini app right now." → **Nothing we build may change how the mini form works.** Phase 17 is designed to leave it untouched: copy or read, never alter, never move its records, until Dara says the company can switch.
- 2026-12-11 · "No, just build what you see fit." (phase 18-20 design), "Start" ×2, "Push to main" ×2 → phases 18-20 database and screens; see `docs/system/review.md`. Also: "Why are you doing 18 to 20 why not just 18" → they are one review flow, built together.
- 2026-12-11 · "Please, after each task you do, tell me in the main point in short what you did, and after that what should I do, or should I change the model or not, and also what to do, what you will do after I say start." → see *How Dara works*: end every task with the four-line report.
- 2026-12-11 · "Phase 16 approved", "Start", "Push to main", then "start" on Sonnet → phase 16 database live; screens built (see `docs/system/field-app.md`).
- 2026-12-11 · "I want you, moving this conversation to another cloud account that I have… update all of the .md files to have full details about the project, how we structure it, where we are right now, what we did, and what we will do" → `docs/HANDOFF.md` written; all notes brought up to date.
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
- 2026-12-20: Delete never blocks: it warns (open repair, HEXING, stock) and erases the meter with its repairs and checks; one log line with counts.
- 2026-12-20: HEXING: the control room can erase ticked meters everywhere (as Omed's delete; also meters only in cancelled files); list filters survive a refresh (per browser tab).
- 2026-12-17: Hidden pages: Teams, Settings and reviewer Records dropped; supervisor My records and manager Records to be built.
- 2026-12-17: Full-app encroachment customer typed by hand needs no account (name required), like the mini form.

## Keep these notes alive
At the end of every step: update *Where we are now*; add Dara's new instructions word for word; add a line to `docs/decisions.md` (and the latest here, keep 4); update the part's file in `docs/system/`; tick `PLAN.md` and its build log; add mistakes and lessons to `MEMORY.md`; Dara's corrections to `REFINING-AND-IMPROVING.md`. Keep this file under ~100 lines.

## Commands
`npm install` · `npm run dev` · `npm run build` (typecheck + build) · `npm test` (vitest).
