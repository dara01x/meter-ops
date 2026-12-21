import { describe, expect, it } from "vitest";
import { PAGES } from "./pages";
import { JOURNEY, ROLES, ROLE_KEYS, roleFromDb, rolesWithPage, splitTabs } from "./roles";
import { strings } from "../i18n/strings";

describe("roles and menus", () => {
  it("has the seven roles of the contract, the payments officer, the viewer and the bill collector", () => {
    expect(ROLE_KEYS).toEqual(["planner", "supervisor", "reviewer", "control", "engineer", "manager", "payments", "viewer", "collector", "admin"]);
    expect(roleFromDb("collector")).toBe("collector"); // 2026-12-22
    expect(rolesWithPage("survey")).toEqual(["collector"]);
    expect(rolesWithPage("surveys")).toEqual(["planner", "engineer", "manager", "admin"]);
  });
  it("hides the pages that are not built yet", () => {
    for (const r of ROLE_KEYS) for (const k of ["teams", "settings"]) expect(ROLES[r].menu).not.toContain(k);
    expect(rolesWithPage("records")).toEqual(["manager", "viewer"]); // read-only records (phase 31; manager 2026-12-17)
    expect(rolesWithPage("mine")).toEqual(["supervisor"]); // My records: the same page, own meters only
    expect(rolesWithPage("payments")).toEqual(["manager", "payments", "admin"]); // manager too (2026-12-21)
    expect(ROLES.manager.menu[0]).toBe("home");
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

describe("roles from the database", () => {
  it("maps the mini form's three roles, and refuses unknown ones", () => {
    expect(roleFromDb("supervisor")).toBe("supervisor");
    expect(roleFromDb("office")).toBe("reviewer");
    expect(roleFromDb("admin")).toBe("admin");
    expect(roleFromDb("planner")).toBe("planner");
    expect(roleFromDb("control")).toBe("control");
    expect(roleFromDb("engineer")).toBe("engineer");
    expect(roleFromDb("manager")).toBe("manager");
    expect(roleFromDb("payments")).toBe("payments");
    expect(roleFromDb("viewer")).toBe("viewer");
    expect(roleFromDb("reviewer")).toBeNull(); // the database calls it 'office'
    expect(roleFromDb("boss")).toBeNull();
    expect(roleFromDb(null)).toBeNull();
  });
});

describe("journey and locks", () => {
  it("has six steps, each owned by a real role, and every role's steps exist", () => {
    expect(JOURNEY).toHaveLength(6);
    for (const r of ROLE_KEYS) for (const s of ROLES[r].steps) expect(s >= 1 && s <= 6).toBe(true);
  });
  it("names the roles that own a page", () => {
    expect(rolesWithPage("tasks")).toEqual(["planner", "manager"]); // manager sees tasks (2026-12-21)
    expect(rolesWithPage("map")).toContain("supervisor");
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
