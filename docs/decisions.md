<!-- Moved out of CLAUDE.md on 2026-12-09 to keep it short. Read when working on this part; keep it true. -->

## Decisions log
- 2026-12-11: The project moves to another Claude account (Dara). Everything the next agent needs is in the repo: `docs/HANDOFF.md`, the design copies and kit, `scripts/dev/`.
- 2026-12-11: Encroachment payments (mini form) approved from the design https://claude.ai/artifact/9BsUXN6GzByyFcXM9T9C5e. Client: the supervisor takes the first payment (or all) at installation; the rest are tracked; a new role for one employee; these records skip Omed's review. My choices Dara accepted: monthly instalments, plan amounts in Lists (admin), name required and account optional, viewer sees them, admin sees the payments page, no SMS. Database pushed (migration 20261211090000).
- 2026-12-10: Phase 14 approved and built: the installation form writes into the mini form's table (Omed reviews both in one place); photos (phase 15) folded in; the database makes every new record "in review" (Dara: keep for both apps).
- 2026-12-09: Mini form: technician name added (typed, required, Dara's choice), top seal before bottom seal, number keypad for number-only boxes. The encroachment payments idea (462,500 IQD in 1-3 instalments, phone number, separate payments page) waits for the client's answers.
- 2026-12-09: Phase 8 (map) approved with "make sure everything is correct … best visuals … best speed". Built with MapLibre GL, OpenFreeMap Positron streets and Esri satellite (both free), three read-only database functions, points kept on the device, tiles kept by the service worker.
- 2026-12-09: The map showed the customer → transformer link from the engineer's file is wrong (0 of 807 customers near their linked transformer). Dara chose "honest map + ask": the link is not shown anywhere on the map, Browse gets a "to check" note, question 9 added for the engineer, no data changed.
- 2026-12-09: Installation colours on the map only for roles that may read the mini form's records (admin, office); other roles colour customers by kind.
- 2026-12-09: Mini form: Previous / Next buttons in the task window so the reviewer need not close it to open another task (Next goes down the list as shown).
- 2026-12-09: Claude names the effort (medium or high) together with the model before each task.
- 2026-12-09: Before every task Claude names the model it needs and, if a switch is needed, waits for Dara to switch.
- 2026-12-09: Which model: Opus for designing phases, database work, loading real data, unclear bugs and reviews; Sonnet for building from an approved artifact, small edits, notes and live tests. Sessions open only meter-ops and smart-meter-ops (Gulsher HR and Deutschland POS loaded large instructions every turn; meter-ops has its own skills).
- 2026-12-09: CLAUDE.md shortened to the essentials; each built part's notes moved to `docs/system/`, the contract to `docs/contract.md`, this log here (Dara asked how to use fewer tokens).
- 2026-12-08: Phase 7 approved and built: browse and search the network with two count views and folded-Arabic search keys; no new tables.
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
