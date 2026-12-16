import { supabase } from "./supabase";
import { squarePhoto } from "@/lib/images";

// Accounts: the administrator's users page and everyone's own account. Screens call these, never Supabase directly.

export type DbUser = { id: string; full_name: string; email: string | null; role: string; team: string | null; active: boolean; avatar_path: string | null; created_at: string };
export type Change = { id: number; field: "role" | "team" | "active" | "photo" | "password"; old_value: string | null; new_value: string | null; created_at: string; changed_by: string | null };

const COLS = "id, full_name, email, role, team, active, avatar_path, created_at";

export async function listUsers(): Promise<DbUser[]> {
  const { data, error } = await supabase.from("profiles").select(COLS).order("full_name");
  if (error) throw error;
  return data as DbUser[];
}

export async function getUser(id: string): Promise<DbUser | null> {
  const { data, error } = await supabase.from("profiles").select(COLS).eq("id", id).maybeSingle();
  if (error) throw error;
  return data as DbUser | null;
}

/** Administrator only (the database refuses anyone else, and refuses your own role/team/status). */
export async function updateUser(id: string, patch: { role?: string; team?: string | null; active?: boolean }): Promise<void> {
  const { error } = await supabase.from("profiles").update(patch).eq("id", id);
  if (error) throw error;
}

/** Administrator only. The database turns this into the new password and keeps no copy of it. */
export async function setPassword(id: string, password: string): Promise<void> {
  const { error } = await supabase.from("password_resets").insert({ profile_id: id, new_password: password });
  if (error) throw error;
}

export async function listChanges(id: string): Promise<Change[]> {
  const { data, error } = await supabase.from("profile_changes").select("id, field, old_value, new_value, created_at, changed_by")
    .eq("profile_id", id).order("created_at", { ascending: false }).limit(30);
  if (error) throw error;
  return data as Change[];
}

/** Your own password (you are signed in). */
export async function changeMyPassword(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}

/** Signed links for profile photos (private store), one call for many. */
export async function photoUrls(paths: string[]): Promise<Record<string, string>> {
  const list = [...new Set(paths.filter(Boolean))];
  if (!list.length) return {};
  const { data } = await supabase.storage.from("avatars").createSignedUrls(list, 3600);
  const out: Record<string, string> = {};
  for (const d of data ?? []) if (d.signedUrl && d.path) out[d.path] = d.signedUrl;
  return out;
}

/** Upload a new photo (cropped and shrunk first) for yourself, or for anyone if you are the administrator; the old file is removed. */
export async function setMyPhoto(userId: string, file: File, oldPath: string | null): Promise<string> {
  const blob = await squarePhoto(file);
  const path = `${userId}/photo-${Date.now()}.jpg`;
  const up = await supabase.storage.from("avatars").upload(path, blob, { contentType: "image/jpeg" });
  if (up.error) throw up.error;
  const { error } = await supabase.from("profiles").update({ avatar_path: path }).eq("id", userId);
  if (error) throw error;
  if (oldPath) await supabase.storage.from("avatars").remove([oldPath]);
  return path;
}

export const setUserPhoto = setMyPhoto;

export type AddError = "emailUsed" | "badEmail" | "badName" | "badTeam" | "passShort" | "unknown";
export type NewPerson = { email: string; name: string; role: string; team: string | null; password: string };

/** Administrator only: make an account that can sign in at once (the database checks everything again). */
export async function createUser(p: NewPerson): Promise<{ id: string } | { error: AddError }> {
  const { data, error } = await supabase.rpc("admin_create_user", { p_email: p.email, p_name: p.name, p_role: p.role, p_team: p.team, p_password: p.password });
  if (!error) return { id: data as string };
  const m = error.message ?? "";
  if (m.includes("email used")) return { error: "emailUsed" };
  if (m.includes("bad email")) return { error: "badEmail" };
  if (m.includes("bad name")) return { error: "badName" };
  if (m.includes("bad team")) return { error: "badTeam" };
  if (m.includes("8 characters")) return { error: "passShort" };
  return { error: "unknown" };
}

/** Remove a photo: your own, or anyone's if you are the administrator. */
export async function removePhoto(userId: string, path: string | null): Promise<void> {
  const { error } = await supabase.from("profiles").update({ avatar_path: null }).eq("id", userId);
  if (error) throw error;
  if (path) await supabase.storage.from("avatars").remove([path]);
}

/** Team names for the team picker. */
export async function listTeamNames(): Promise<string[]> {
  const { data } = await supabase.from("lookup_options").select("value").eq("kind", "team").eq("active", true).order("value");
  return (data ?? []).map((r) => r.value as string);
}

/** Active teams with their list id (for renaming on the Teams tab). */
export async function listTeamRows(): Promise<{ id: number; value: string }[]> {
  const { data, error } = await supabase.from("lookup_options").select("id, value").eq("kind", "team").eq("active", true).order("value");
  if (error) throw error;
  return data as { id: number; value: string }[];
}

