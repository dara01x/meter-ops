# Test helpers (for live testing with temporary accounts)

We have **one database** (the live one, also used by the mini form every day). Every test therefore uses temporary accounts
whose email starts with `tmp-`, and everything is deleted afterwards. Never put the team code or a password in a file: pass them
as environment variables in the command only.

| File | What it does |
|---|---|
| `temp-accounts.mjs` | Signs up `tmp-enc-sup`, `tmp-enc-pay`, `tmp-enc-adm` through the normal sign-up. Needs `KEY` (the publishable key, it is in the mini form's `app.js`), `CODE` (the team code: read it with SQL `select value from private.app_secrets where key='team_code'`, never write it down) and `TEST_PASSWORD`. Then set roles with SQL (`update public.profiles set role = ... where email = ...`). Rename the emails for your test. |
| `remove-test-photos.mjs` | Deletes a temporary user's photos from the `installation-photos` bucket through the Storage API. A user cannot delete files by default: first add a temporary policy, e.g. `create policy tmp_del on storage.objects for delete to authenticated using (bucket_id='installation-photos' and (storage.foldername(name))[1]='<user id>');`, run the script, then `drop policy tmp_del on storage.objects;` |
| `example-e2e-mini-form.cjs` | Playwright run of the mini form (supervisor on a phone, payments officer and admin on a computer) against a local build (`npm run build` in `smart-meter-ops`, then `npx serve dist -l 8766`). |
| `example-e2e-app-form.cjs` | Playwright run of the full app's installation form (phase 14) with a fake camera that shows a barcode. |

## Cleanup checklist (after every live test)
```sql
delete from public.installations where submitted_by in (select id from auth.users where email like 'tmp-%');
delete from auth.users where email like 'tmp-%';
-- reset the INS- counter to the last real number
select setval('private.installation_code_seq', (select coalesce(max(substring(task_id from 5)::int),0) from public.installations where task_id ~ '^INS-[0-9]+$'));
-- then check: 0 tmp users, 0 tmp files, 0 tmp policies, installations count back to what it was
select (select count(*) from auth.users where email like 'tmp-%') users,
       (select count(*) from pg_policies where policyname like 'tmp%') policies,
       (select count(*) from public.installations) installations;
```
Other counters to reset when a test used them: `private.task_code_seq` (tasks `T-0001`).

## Database tests without leaving anything
Run the migration and a `do $t$ … raise exception 'RESULT %', res; end $t$;` block inside `begin; … rollback;` with the SQL
tool. Inside the block switch users with `perform set_config('request.jwt.claims', json_build_object('sub', <user id>, 'role','authenticated')::text, true); set local role authenticated;`
and back with `reset role`. Give inserted installations an explicit `task_id` like `TEST-1` so the real `INS-` counter is not used.
Wrap each "should be refused" step in `begin … exception when others then … end;`. Then check the database is clean.
