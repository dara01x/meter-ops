import { supabase } from "./supabase";

// The company's network data (phase 6), loaded by the developers. Screens only read it.

export type NetworkCounts = { feeders: number; transformers: number; customers: number; regular: number; encroachment: number; to_check: number };
export type NetworkLoad = { id: number; file_name: string; area: string | null; counts: Record<string, number>; loaded_at: string };
export type NetworkQuestion = { id: number; question_ar: string; question_en: string; status: "waiting" | "answered"; answer: string | null };
export type TransformerDetails = {
  transformer_id: number; code: string; capacity_kva: number | null; kind: string | null; origin: string | null; serial: string | null;
  pole_no: string | null; place: string | null; qualified: string | null; supply: string | null; hv_fuse: string | null; lv_breaker: string | null;
  arrester: string | null; cable: string | null; notes: string | null; latitude: number | null; longitude: number | null; needs_check: string | null;
};

export async function networkCounts(): Promise<NetworkCounts> {
  const { data, error } = await supabase.from("network_counts").select("*").single();
  if (error) throw error;
  return data as NetworkCounts;
}
export async function listLoads(): Promise<NetworkLoad[]> {
  const { data, error } = await supabase.from("network_loads").select("id, file_name, area, counts, loaded_at").order("loaded_at", { ascending: false });
  if (error) throw error;
  return data as NetworkLoad[];
}
export async function listQuestions(): Promise<NetworkQuestion[]> {
  const { data, error } = await supabase.from("network_questions").select("id, question_ar, question_en, status, answer").order("id");
  if (error) throw error;
  return data as NetworkQuestion[];
}
export async function transformerDetails(id: number): Promise<TransformerDetails | null> {
  const { data, error } = await supabase.from("transformer_details")
    .select("transformer_id, code, capacity_kva, kind, origin, serial, pole_no, place, qualified, supply, hv_fuse, lv_breaker, arrester, cable, notes, latitude, longitude, needs_check")
    .eq("transformer_id", id).maybeSingle();
  if (error) throw error;
  return data as TransformerDetails | null;
}
/** How many customers each transformer has (regular / encroachment). */
export async function customerCounts(transformerId: number): Promise<{ regular: number; encroachment: number }> {
  const q = (kind: string) => supabase.from("customers").select("id", { count: "exact", head: true }).eq("transformer_id", transformerId).eq("kind", kind);
  const [a, b] = await Promise.all([q("regular"), q("encroachment")]);
  if (a.error) throw a.error; if (b.error) throw b.error;
  return { regular: a.count ?? 0, encroachment: b.count ?? 0 };
}
