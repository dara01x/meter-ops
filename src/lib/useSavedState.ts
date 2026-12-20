import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { usePerson } from "@/app/session";

// A page's filters kept through a refresh (client, 2026-12-20: "whenever the user selects a filter … and refreshes the
// filter reset"). Kept in this browser tab only (sessionStorage), per person: a new tab or a new sign-in starts clean.
// Plain objects are merged over the starting value, so a filter added later still gets its default.

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

export function readSaved<T>(key: string, initial: T): T {
  try {
    const raw = sessionStorage.getItem(key);
    if (raw == null) return initial;
    const v = JSON.parse(raw) as unknown;
    if (isObj(initial)) return isObj(v) ? ({ ...initial, ...pick(v, initial) } as T) : initial;
    return typeof v === typeof initial ? (v as T) : initial;
  } catch { return initial; }
}
// Only the keys the starting value has, each with the same kind of value.
function pick(v: Record<string, unknown>, initial: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(initial)) if (k in v && typeof v[k] === typeof initial[k]) out[k] = v[k];
  return out;
}

export function useSavedState<T>(name: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
  const { id } = usePerson();
  const key = `mo-f-${id}-${name}`;
  const [v, setV] = useState<T>(() => readSaved(key, initial));
  useEffect(() => { try { sessionStorage.setItem(key, JSON.stringify(v)); } catch { /* full or blocked: filters just reset */ } }, [key, v]);
  return [v, setV];
}
