import { beforeEach, describe, expect, it } from "vitest";
import { readSaved } from "./useSavedState";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as { sessionStorage?: unknown }).sessionStorage = {
    getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v),
  };
});

describe("saved filters", () => {
  it("gives the start value when nothing is saved or the saved value is broken", () => {
    expect(readSaved("a", "week")).toBe("week");
    store.set("a", "{not json");
    expect(readSaved("a", "week")).toBe("week");
  });
  it("gives back a saved value of the same kind", () => {
    store.set("a", JSON.stringify("today"));
    expect(readSaved("a", "week")).toBe("today");
    store.set("a", JSON.stringify(5));
    expect(readSaved("a", "week")).toBe("week");
  });
  it("merges saved filters over the defaults and drops unknown or wrong keys", () => {
    store.set("f", JSON.stringify({ team: "Team 01", q: 7, old: "x" }));
    expect(readSaved("f", { team: "", q: "", range: "30d" })).toEqual({ team: "Team 01", q: "", range: "30d" });
  });
});
