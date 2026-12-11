import { createClient } from "/home/user/meter-ops/node_modules/@supabase/supabase-js/dist/index.mjs";
const c = createClient("https://mzpnehnsscveljagzopr.supabase.co", process.env.KEY, { auth: { persistSession: false } });
for (const n of ["sup", "pay", "adm"]) {
  const { data, error } = await c.auth.signUp({ email: `tmp-enc-${n}@example.com`, password: process.env.TEST_PASSWORD, options: { data: { full_name: `تجربة ${n}`, team: "Team 01", team_code: process.env.CODE } } });
  console.log(n, error?.message ?? data.user?.id);
}
