import { createClient } from "@supabase/supabase-js";

// The only Supabase client. All database code lives in src/data/; screens never call Supabase directly.
// Both values are public by design (the publishable key is meant for the browser; Row Level Security protects the data).
const url = import.meta.env.VITE_SUPABASE_URL ?? "https://mzpnehnsscveljagzopr.supabase.co";
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_apI1S6mn-ykFMLt6s8cbjg_bfHlizmk";

export const supabase = createClient(url, key);
