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

/* ---------- Browse (phase 7) ---------- */
export type FeederRow = { id: number; name: string; number: string | null; area: string; needs_check: string | null; transformers: number; customers: number; regular: number };
export type TransformerRow = TransformerDetails & { id: number; name: string; feeder_id: number | null; feeder_name: string | null; customers: number; regular: number };
export type Customer = { id: number; kind: "regular" | "encroachment"; name: string | null; account_no: string | null; meter_no: string | null; phone: string | null; category: string | null; latitude: number | null; longitude: number | null; transformer_id: number | null };
export type CustomerKind = "all" | "regular" | "encroachment";

/** Arabic letters folded the way the database's search keys are (أ/إ/آ = ا, ى = ي, ة = ه), digits normalised. */
export function foldSearch(s: string): string {
  return s.toLowerCase().trim()
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[%_,()]/g, " ").replace(/\s+/g, " ");
}
const TR_COLS = "id, name, feeder_id, feeder_name, code, capacity_kva, kind, origin, serial, pole_no, place, qualified, supply, hv_fuse, lv_breaker, arrester, cable, notes, latitude, longitude, needs_check, customers, regular";
const CU_COLS = "id, kind, name, account_no, meter_no, phone, category, latitude, longitude, transformer_id";

export async function listFeeders(): Promise<FeederRow[]> {
  const { data, error } = await supabase.from("network_feeders").select("*").order("name");
  if (error) throw error;
  return data as FeederRow[];
}
export async function listFeederTransformers(feederId: number): Promise<TransformerRow[]> {
  const { data, error } = await supabase.from("network_transformers").select(TR_COLS).eq("feeder_id", feederId).order("name");
  if (error) throw error;
  return data as unknown as TransformerRow[];
}
export async function getTransformer(id: number): Promise<TransformerRow | null> {
  const { data, error } = await supabase.from("network_transformers").select(TR_COLS).eq("id", id).maybeSingle();
  if (error) throw error;
  return data as unknown as TransformerRow | null;
}
export async function getFeeder(id: number): Promise<FeederRow | null> {
  const { data, error } = await supabase.from("network_feeders").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data as FeederRow | null;
}
/** One page (50) of a transformer's customers, with the total for the filter. */
export async function listCustomers(transformerId: number, kind: CustomerKind, q: string, page: number): Promise<{ rows: Customer[]; total: number }> {
  let req = supabase.from("customers").select(CU_COLS, { count: "exact" }).eq("transformer_id", transformerId);
  if (kind !== "all") req = req.eq("kind", kind);
  for (const w of foldSearch(q).split(" ").filter(Boolean)) req = req.ilike("search_key", `%${w}%`);
  const { data, error, count } = await req.order("name", { nullsFirst: false }).order("id").range(page * 50, page * 50 + 49);
  if (error) throw error;
  return { rows: data as Customer[], total: count ?? 0 };
}
/** Transformers (number, place, serial) and customers (name, account, meter, phone) that match every word. */
export async function searchNetwork(q: string): Promise<{ transformers: TransformerRow[]; customers: (Customer & { transformer: string | null })[]; customerTotal: number }> {
  const words = foldSearch(q).split(" ").filter(Boolean);
  if (!words.length) return { transformers: [], customers: [], customerTotal: 0 };
  let tr = supabase.from("network_transformers").select(TR_COLS);
  let cu = supabase.from("customers").select(`${CU_COLS}, lookup_options(value)`, { count: "exact" });
  for (const w of words) { tr = tr.ilike("search_key", `%${w}%`); cu = cu.ilike("search_key", `%${w}%`); }
  const [a, b] = await Promise.all([tr.order("name").limit(20), cu.order("name", { nullsFirst: false }).limit(30)]);
  if (a.error) throw a.error; if (b.error) throw b.error;
  const customers = (b.data ?? []).map((r) => {
    const { lookup_options, ...rest } = r as unknown as Customer & { lookup_options: { value: string } | null };
    return { ...rest, transformer: lookup_options?.value ?? null };
  });
  return { transformers: a.data as unknown as TransformerRow[], customers, customerTotal: b.count ?? 0 };
}
