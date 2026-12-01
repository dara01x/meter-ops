import { createContext, useContext, useState, type ReactNode } from "react";
import { isRole, type Role } from "./roles";

// Phase 1 only: there is no sign-in yet, so the role is picked in a preview bar.
// Phase 2 replaces this with the real Supabase session and the person's role from `profiles`.
const KEY = "mo-preview-role";

function readRole(): Role {
  try {
    const r = localStorage.getItem(KEY);
    if (isRole(r)) return r;
  } catch {
    /* storage blocked */
  }
  return "planner";
}

type SessionValue = { role: Role; name: string | null; setPreviewRole: (r: Role) => void; isPreview: true };
const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<Role>(readRole);
  const setPreviewRole = (r: Role) => {
    setRole(r);
    try {
      localStorage.setItem(KEY, r);
    } catch {
      /* not saved */
    }
  };
  return <SessionContext.Provider value={{ role, name: null, setPreviewRole, isPreview: true }}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const v = useContext(SessionContext);
  if (!v) throw new Error("useSession must be used inside SessionProvider");
  return v;
}
