import { createClient } from "/home/user/meter-ops/node_modules/@supabase/supabase-js/dist/index.mjs";
const c = createClient("https://mzpnehnsscveljagzopr.supabase.co", process.env.KEY, { auth: { persistSession: false } });
await c.auth.signInWithPassword({ email: "tmp-enc-sup@example.com", password: process.env.TEST_PASSWORD });
const uid = (await c.auth.getUser()).data.user.id;
const { data: dirs } = await c.storage.from("installation-photos").list(uid);
const paths = [];
for (const d of dirs ?? []) { const { data: fs } = await c.storage.from("installation-photos").list(`${uid}/${d.name}`); for (const f of fs ?? []) paths.push(`${uid}/${d.name}/${f.name}`); }
console.log("files", paths.length);
const r = await c.storage.from("installation-photos").remove(paths); console.log("removed", r.data?.length, r.error?.message ?? "");
