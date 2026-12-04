import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

// A page can put one action in the phone header (the gold + beside the title), e.g. "New team" on Lists.
export type HeaderAction = { label: string; onClick: () => void } | null;
const Ctx = createContext<{ action: HeaderAction; set: (a: HeaderAction) => void }>({ action: null, set: () => {} });

export function HeaderActionProvider({ children }: { children: ReactNode }) {
  const [action, set] = useState<HeaderAction>(null);
  return <Ctx.Provider value={{ action, set }}>{children}</Ctx.Provider>;
}

export const useHeaderActionValue = () => useContext(Ctx).action;

/** Shows the page's action in the phone header while the page is open. */
export function useHeaderAction(action: HeaderAction) {
  const { set } = useContext(Ctx);
  const label = action?.label;
  const onClick = action?.onClick;
  useEffect(() => {
    set(label && onClick ? { label, onClick } : null);
    return () => set(null);
  }, [set, label, onClick]);
}
