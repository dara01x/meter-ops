import { describe, expect, it } from "vitest";
import { PAGES } from "./pages";
import { ROLES, ROLE_KEYS, splitTabs } from "./roles";
import { strings } from "../i18n/strings";

describe("roles and menus", () => {
  it("has the seven roles of the contract", () => {
    expect(ROLE_KEYS).toEqual(["planner", "supervisor", "reviewer", "control", "engineer", "manager", "admin"]);
  });
  it("every menu item is a known page, without repeats", () => {
    for (const r of ROLE_KEYS) {
      const menu = ROLES[r].menu;
      expect(menu.length).toBeGreaterThan(0);
      expect(new Set(menu).size).toBe(menu.length);
      for (const k of menu) expect(PAGES[k]).toBeDefined();
    }
  });
  it("phone tabs: up to 4 tabs, otherwise 3 and the rest under More", () => {
    expect(splitTabs(["today", "map", "mine", "profile"])).toEqual({ tabs: ["today", "map", "mine", "profile"], more: [] });
    expect(splitTabs(["home", "tasks", "teams", "network", "map"])).toEqual({ tabs: ["home", "tasks", "teams"], more: ["network", "map"] });
  });
});

describe("words", () => {
  it("every word exists in Arabic and English", () => {
    expect(Object.keys(strings.en).sort()).toEqual(Object.keys(strings.ar).sort());
    for (const k of Object.keys(PAGES) as (keyof typeof PAGES)[]) {
      expect(PAGES[k].ar[0]).not.toBe("");
      expect(PAGES[k].en[0]).not.toBe("");
    }
  });
});
