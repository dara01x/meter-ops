import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { fetchMyProfile, getSession, onAuthChange, signOut as doSignOut } from "@/data/auth";
import { photoUrls } from "@/data/users";
import { roleFromDb, type Role } from "./roles";

// The signed-in person: from Supabase Auth and the person's own `profiles` row.
export type Person = {
  id: string; email: string; name: string; role: Role; team: string | null;
  avatarPath: string | null; avatarUrl: string | null; joined: string;
};
export type Notice = "noAccess" | "switchedOff";
type State =
  | { status: "loading" }
  | { status: "signedOut"; notice?: Notice }
  | { status: "signedIn"; person: Person };

type SessionValue = State & { signOut: () => Promise<void>; refresh: () => Promise<void> };
const SessionContext = createContext<SessionValue | null>(null);

const ME_KEY = "mo-me";
function readSavedPerson(userId: string): Person | null {
  try {
    const p = JSON.parse(localStorage.getItem(ME_KEY) || "null") as Person | null;
    return p && p.id === userId && roleFromDb(p.role === "reviewer" ? "office" : p.role) ? p : null;
  } catch { return null; }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: "loading" });

  const load = useCallback(async (userId: string | null, email: string) => {
    if (!userId) return setState((s) => (s.status === "signedOut" ? s : { status: "signedOut" }));
    // No internet: open at once with the account as last read on this phone (if any), instead of waiting for retries.
    if (!navigator.onLine) {
      const saved = readSavedPerson(userId);
      if (saved) return setState({ status: "signedIn", person: saved });
    }
    try {
      const p = await fetchMyProfile(userId);
      const role = roleFromDb(p?.role);
      if (!p || !role || !p.active) {
        await doSignOut();
        return setState({ status: "signedOut", notice: p && !p.active ? "switchedOff" : "noAccess" });
      }
      const urls = p.avatar_path ? await photoUrls([p.avatar_path]).catch(() => ({} as Record<string, string>)) : {};
      const person: Person = {
        id: p.id, email: p.email ?? email, name: p.full_name || email, role, team: p.team,
        avatarPath: p.avatar_path, avatarUrl: p.avatar_path ? urls[p.avatar_path] ?? null : null, joined: p.created_at,
      };
      try { localStorage.setItem(ME_KEY, JSON.stringify({ ...person, avatarUrl: null })); } catch { /* ignore */ }
      setState({ status: "signedIn", person });
    } catch {
      // The account row could not be read (no internet). A phone that signed in before keeps working with the
      // account as it was last read (the database still checks every request when the internet is back);
      // anyone else stays out rather than guess a role.
      const saved = readSavedPerson(userId);
      setState(saved ? { status: "signedIn", person: saved } : { status: "signedOut" });
    }
  }, []);

  useEffect(() => {
    let alive = true;
    getSession().then((s) => { if (alive) void load(s?.user.id ?? null, s?.user.email ?? ""); });
    const stop = onAuthChange((s) => {
      // Defer: Supabase asks that no Supabase call runs inside its own callback.
      setTimeout(() => { if (alive) void load(s?.user.id ?? null, s?.user.email ?? ""); }, 0);
    });
    return () => { alive = false; stop(); };
  }, [load]);

  const signOut = useCallback(async () => {
    await doSignOut();
    setState({ status: "signedOut" });
  }, []);

  const refresh = useCallback(async () => {
    const s = await getSession();
    await load(s?.user.id ?? null, s?.user.email ?? "");
  }, [load]);

  return <SessionContext.Provider value={{ ...state, signOut, refresh }}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const v = useContext(SessionContext);
  if (!v) throw new Error("useSession must be used inside SessionProvider");
  return v;
}

/** For pages inside the app shell, where someone is always signed in. */
export function usePerson(): Person {
  const s = useSession();
  if (s.status !== "signedIn") throw new Error("usePerson outside a signed-in page");
  return s.person;
}
