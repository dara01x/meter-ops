<!-- Moved out of CLAUDE.md on 2026-12-09 to keep it short. Read when working on this part; keep it true. -->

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
