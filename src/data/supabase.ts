import { createClient } from "@supabase/supabase-js";

// The only Supabase client. All database code lives in src/data/; screens never call Supabase directly.
// Both values are public by design (the publishable key is meant for the browser; Row Level Security protects the data).
const url = import.meta.env.VITE_SUPABASE_URL ?? "https://mzpnehnsscveljagzopr.supabase.co";
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_apI1S6mn-ykFMLt6s8cbjg_bfHlizmk";

export const supabase = createClient(url, key);

/** Reads every row of a query, 1,000 at a time (the database answers 1,000 rows at most per request). */
export async function readAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw error;
    all.push(...(data ?? []));
    if (!data || data.length < 1000) return all;
  }
}
