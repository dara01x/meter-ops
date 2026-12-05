import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";

// Sign-in, sign-up and the person's own account row. Screens call these, never Supabase directly.

export type DbProfile = { id: string; full_name: string; role: string; team: string | null; email: string | null; active: boolean; avatar_path: string | null; created_at: string };
export type AuthError = "wrong" | "many" | "network" | "emailUsed" | "teamCode" | "switchedOff" | "unknown";

const toDigits = (s: string) => s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
const cleanEmail = (e: string) => toDigits(e).trim().toLowerCase();

function classify(err: { message?: string; status?: number; name?: string } | null): AuthError {
  if (!err) return "unknown";
  const m = (err.message ?? "").toLowerCase();
  if (err.status === 429 || m.includes("rate limit") || m.includes("too many")) return "many";
  if (m.includes("banned")) return "switchedOff";
  if (m.includes("invalid login") || m.includes("invalid credentials")) return "wrong";
  if (m.includes("already registered") || m.includes("already been registered") || m.includes("user already exists")) return "emailUsed";
  // A refused team code reaches us only as this message (the database trigger raises; see MEMORY.md).
  if (m.includes("database error saving new user")) return "teamCode";
  if (m.includes("fetch") || m.includes("network") || err.name === "AuthRetryableFetchError") return "network";
  return "unknown";
}

export async function getSession(): Promise<Session | null> {
  const { data } = await supabase.auth.getSession();
  return data.session;
}

export function onAuthChange(cb: (s: Session | null) => void) {
  const { data } = supabase.auth.onAuthStateChange((_event, s) => cb(s));
  return () => data.subscription.unsubscribe();
}

export async function signIn(email: string, password: string): Promise<AuthError | null> {
  const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail(email), password });
  return error ? classify(error) : null;
}

export async function signUp(p: { name: string; email: string; password: string; team: string; code: string }): Promise<AuthError | null> {
  const { error } = await supabase.auth.signUp({
    email: cleanEmail(p.email),
    password: p.password,
    options: { data: { full_name: p.name.trim(), team: p.team, team_code: toDigits(p.code).trim() } },
  });
  return error ? classify(error) : null;
}

export async function signOut(): Promise<void> {
  // The task list kept on the phone for no internet goes with the person.
  try { Object.keys(localStorage).filter((k) => k.startsWith("mo-today-") || k === "mo-me").forEach((k) => localStorage.removeItem(k)); } catch { /* ignore */ }
  await supabase.auth.signOut();
}

export async function fetchMyProfile(userId: string): Promise<DbProfile | null> {
  const { data, error } = await supabase.from("profiles").select("id, full_name, role, team, email, active, avatar_path, created_at").eq("id", userId).maybeSingle();
  if (error) throw error;
  return data as DbProfile | null;
}

/** Team names for the sign-up form (readable before sign-in; nothing else is). */
export async function listTeams(): Promise<string[]> {
  const { data, error } = await supabase.from("lookup_options").select("value").eq("kind", "team").eq("active", true).order("value");
  if (error) return [];
  return (data ?? []).map((r) => r.value as string);
}
