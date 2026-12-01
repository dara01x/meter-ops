import type { PageKey } from "./pages";

// The seven roles of the contract and the menu each one sees (agreed in the phase 1 artifact).
export type Role = "planner" | "supervisor" | "reviewer" | "control" | "engineer" | "manager" | "admin";

export const ROLES: Record<Role, { ar: string; en: string; menu: PageKey[] }> = {
  planner: { ar: "المخطط", en: "Planner", menu: ["home", "tasks", "teams", "network", "map"] },
  supervisor: { ar: "المشرف الميداني", en: "Field supervisor", menu: ["today", "map", "mine", "profile"] },
  reviewer: { ar: "مراجع المكتب", en: "Office reviewer", menu: ["home", "review", "records", "map"] },
  control: { ar: "غرفة السيطرة", en: "Control room", menu: ["home", "meters", "hexing", "map"] },
  engineer: { ar: "المهندس الفني", en: "Technical engineer", menu: ["home", "tickets", "meters", "map"] },
  manager: { ar: "المدير", en: "Manager", menu: ["dashboards", "records", "stock", "map"] },
  admin: { ar: "مسؤول النظام", en: "Administrator", menu: ["home", "users", "lists", "network", "stock", "settings"] },
};

export const ROLE_KEYS = Object.keys(ROLES) as Role[];
export const isRole = (k: string | null | undefined): k is Role => !!k && k in ROLES;

/** Phone tab bar: up to 4 tabs; with 5 or more items, 3 tabs and the rest behind "More". */
export function splitTabs(menu: PageKey[]): { tabs: PageKey[]; more: PageKey[] } {
  if (menu.length <= 4) return { tabs: menu, more: [] };
  return { tabs: menu.slice(0, 3), more: menu.slice(3) };
}

/**
 * The database has 3 roles today (from the mini form): supervisor, office, admin.
 * Until phase 3 adds the other four, they show as field supervisor, office reviewer and administrator.
 * A role the app does not know gives no access (null).
 */
export function roleFromDb(dbRole: string | null | undefined): Role | null {
  switch (dbRole) {
    case "supervisor": return "supervisor";
    case "office": return "reviewer";
    case "admin": return "admin";
    default: return isRole(dbRole) ? dbRole : null;
  }
}
