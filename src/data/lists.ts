import { readAll, supabase } from "./supabase";

// The Lists page: teams, feeders and transformers (table lookup_options, shared with the temporary form).

export type ListKind = "team" | "feeder" | "transformer";
export type ListItem = {
  id: number; kind: ListKind; value: string; active: boolean; feeder_id: number | null;
  people: number; installations: number; transformers: number;
};
export type ListChange = { id: number; action: "add" | "rename" | "hide" | "show" | "feeder" | "delete"; old_value: string | null; new_value: string | null; changed_by: string | null; created_at: string };
export type ListError = "nameTaken" | "inUse" | "unknown";

/** Every item (the administrator also sees hidden ones) with where it is used. */
export async function listItems(): Promise<ListItem[]> {
  const [items, usage] = await Promise.all([
    readAll((a, b) => supabase.from("lookup_options").select("id, kind, value, active, feeder_id").order("value").order("id").range(a, b)),
    readAll((a, b) => supabase.from("list_usage").select("id, people, installations, transformers").order("id").range(a, b)),
  ]);
  const use = new Map(usage.map((u) => [u.id as number, u]));
  return items.map((r) => {
    const u = use.get(r.id as number);
    return { ...(r as Omit<ListItem, "people" | "installations" | "transformers">), people: u?.people ?? 0, installations: u?.installations ?? 0, transformers: u?.transformers ?? 0 };
  });
}

function toError(e: { code?: string; message?: string }): ListError {
  if (e.code === "23505") return "nameTaken";
  if ((e.message ?? "").includes("in use")) return "inUse";
  return "unknown";
}

export async function addItem(kind: ListKind, value: string, feederId: number | null): Promise<ListError | null> {
  const { error } = await supabase.from("lookup_options").insert({ kind, value: value.trim(), feeder_id: kind === "transformer" ? feederId : null });
  return error ? toError(error) : null;
}

export async function updateItem(id: number, patch: { value?: string; active?: boolean; feeder_id?: number | null }): Promise<ListError | null> {
  const { error } = await supabase.from("lookup_options").update(patch).eq("id", id);
  return error ? toError(error) : null;
}

export async function deleteItem(id: number): Promise<ListError | null> {
  const { error } = await supabase.from("lookup_options").delete().eq("id", id);
  return error ? toError(error) : null;
}

export async function listItemHistory(id: number): Promise<ListChange[]> {
  const { data, error } = await supabase.from("list_changes").select("id, action, old_value, new_value, changed_by, created_at")
    .eq("option_id", id).order("created_at", { ascending: false }).limit(30);
  if (error) throw error;
  return data as ListChange[];
}

/** Names of people, for the history lines. */
export async function personNames(ids: string[]): Promise<Record<string, string>> {
  const list = [...new Set(ids.filter(Boolean))];
  if (!list.length) return {};
  const { data } = await supabase.from("profiles").select("id, full_name").in("id", list);
  return Object.fromEntries((data ?? []).map((p) => [p.id as string, p.full_name as string]));
}
