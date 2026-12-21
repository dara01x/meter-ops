import type { PageKey } from "./pages";

// The seven roles of the contract and the menu each one sees (agreed in the phase 1 artifact),
// plus the payments officer of encroachment customers and the viewer who copies records (phase 31, from the mini form).
// Hidden since phase 30 (2026-12-13), not needed (Dara 2026-12-17): teams (planner, on Lists), settings (admin, on Lists),
// records for the reviewer (the Review page's "All" tab). Records (read-only) is the viewer's and the manager's;
// My records is the supervisor's (the same page, the database shows them only their own meters).
// Manager (client edit 2026-12-21): Home, full Payments, and Tasks, HEXING files, Tickets and Network to see (no other role's buttons).
export type Role = "planner" | "supervisor" | "reviewer" | "control" | "engineer" | "manager" | "payments" | "viewer" | "collector" | "admin";

type RoleInfo = {
  ar: string; en: string; menu: PageKey[];
  /** Steps of the meter's journey (1-6, see JOURNEY) this role owns. */
  steps: number[];
  /** One sentence on the role's part, in Arabic and English. */
  part: { ar: string; en: string };
};

export const ROLES: Record<Role, RoleInfo> = {
  planner: { ar: "المخطط", en: "Planner", menu: ["home", "tasks", "dashboards", "stock", "network", "surveys", "map"], steps: [1],
    part: { ar: "تخطّط العمل اليومي: أي فريق يركّب أين، على أي مغذٍّ ومحولة، وكم عداداً.", en: "You plan the daily work: which team installs where, on which feeder and transformer, and how many meters." } },
  supervisor: { ar: "المشرف الميداني", en: "Field supervisor", menu: ["today", "mine", "map", "profile"], steps: [2],
    part: { ar: "تنفّذ العمل في الميدان: تبدأ وتنهي كل بيت، تملأ الاستمارة، تمسح العداد، تلتقط الصور وترسل.", en: "You do the work in the field: start and stop each house, fill in the form, scan the meter, take the photos and send." } },
  reviewer: { ar: "مراجع المكتب", en: "Office reviewer", menu: ["home", "review", "stock", "map"], steps: [3],
    part: { ar: "تراجع كل تركيب يرسله الميدان، وتقبله أو تعيده مع السبب.", en: "You check every installation the field sends, and accept it or return it with a reason." } },
  control: { ar: "غرفة السيطرة", en: "Control room", menu: ["home", "meters", "tickets", "hexing", "stock", "dashboards", "map"], steps: [4, 5],
    part: { ar: "تسجّل العدادات المقبولة في هيكسنغ عبر Excel، وتتابع الحالات الأربع لكل عداد.", en: "You register approved meters in HEXING by Excel and follow each meter's four statuses." } },
  engineer: { ar: "المهندس الفني", en: "Technical engineer", menu: ["home", "tickets", "meters", "surveys", "map"], steps: [6],
    part: { ar: "تصلح العدادات التي فيها مشكلة عبر التذاكر، حتى تؤكد غرفة السيطرة.", en: "You fix meters with a problem through tickets, until the control room confirms." } },
  manager: { ar: "المدير", en: "Manager", menu: ["home", "dashboards", "tasks", "meters", "records", "hexing", "tickets", "payments", "stock", "network", "surveys", "map"], steps: [1, 2, 3, 4, 5, 6],
    part: { ar: "تتابع العمل كله: لوحات المتابعة والمهام والعدادات والسجلات والتذاكر وملفات هيكسنغ والمخزن والشبكة، وتسجّل دفعات التجاوز.", en: "You follow all the work (dashboards, tasks, meters, records, tickets, HEXING files, stock, network) and record encroachment payments." } },
  payments: { ar: "مسؤول الدفعات", en: "Payments officer", menu: ["payments", "profile"], steps: [],
    part: { ar: "تسجّل دفعات زبائن التجاوز وتتابع المتأخرين.", en: "You record the encroachment customers' payments and follow those who are late." } },
  viewer: { ar: "مشاهد", en: "Viewer", menu: ["records", "profile"], steps: [],
    part: { ar: "تطّلع على السجلات وتنسخها إلى نظام الشركة: بحث وتفاصيل وصور وExcel، دون تعديل.", en: "You look up records and copy them to the company system: search, details, photos and Excel, without changes." } },
  collector: { ar: "الجابي", en: "Bill collector", menu: ["survey", "profile"], steps: [],
    part: { ar: "تزور كل بيت قبل فريق التركيب وتسجّل: ميزانية، مطابقة القسيمة، نظامي أو غير نظامي.", en: "You visit each house before the install team and record: account, coupon match, regular or not." } },
  admin: { ar: "مسؤول النظام", en: "Administrator", menu: ["home", "dashboards", "users", "lists", "network", "meters", "tickets", "hexing", "payments", "surveys", "map", "stock"], steps: [],
    part: { ar: "تدير الأشخاص: الحسابات والأدوار والفرق والقوائم.", en: "You manage the people: accounts, roles, teams and lists." } },
};

/** The meter's journey: each step and the role that does it. */
export const JOURNEY: { ar: string; en: string; role: Role }[] = [
  { ar: "التخطيط", en: "Plan", role: "planner" },
  { ar: "التركيب", en: "Install", role: "supervisor" },
  { ar: "المراجعة", en: "Review", role: "reviewer" },
  { ar: "التسجيل في هيكسنغ", en: "Register in HEXING", role: "control" },
  { ar: "تأكيد الاتصال", en: "Confirm connected", role: "control" },
  { ar: "الإصلاح", en: "Repair", role: "engineer" },
];

/** The roles whose menu has this page (for the "not for your role" screen). */
export const rolesWithPage = (page: PageKey): Role[] => (Object.keys(ROLES) as Role[]).filter((r) => ROLES[r].menu.includes(page));

export const ROLE_KEYS = Object.keys(ROLES) as Role[];
export const isRole = (k: string | null | undefined): k is Role => !!k && k in ROLES;

/** Phone tab bar: up to 4 tabs; with 5 or more items, 3 tabs and the rest behind "More". */
export function splitTabs(menu: PageKey[]): { tabs: PageKey[]; more: PageKey[] } {
  if (menu.length <= 4) return { tabs: menu, more: [] };
  return { tabs: menu.slice(0, 3), more: menu.slice(3) };
}

/**
 * Database role → app role. The database keeps the mini form's names: 'office' is the office reviewer.
 * Since phase 3 it also holds planner, control, engineer and manager; payments and viewer since phase 31. Anything else gives no access (null).
 */
export function roleFromDb(dbRole: string | null | undefined): Role | null {
  switch (dbRole) {
    case "supervisor": return "supervisor";
    case "office": return "reviewer";
    case "admin": return "admin";
    case "planner": return "planner";
    case "control": return "control";
    case "engineer": return "engineer";
    case "manager": return "manager";
    case "payments": return "payments";
    case "viewer": return "viewer";
    case "collector": return "collector";
    default: return null;
  }
}

/** App role → database role ('reviewer' is stored as 'office' for the mini form). */
export const roleToDb = (r: Role): string => (r === "reviewer" ? "office" : r);

/** Every role the database knows, in the order of the "Add user" list. */
export const DB_ROLES: { db: string; ar: string; en: string }[] = [
  { db: "planner", ...pick("planner") }, { db: "supervisor", ...pick("supervisor") }, { db: "office", ...pick("reviewer") },
  { db: "control", ...pick("control") }, { db: "engineer", ...pick("engineer") }, { db: "manager", ...pick("manager") },
  { db: "payments", ...pick("payments") }, { db: "viewer", ...pick("viewer") }, { db: "collector", ...pick("collector") },
  { db: "admin", ...pick("admin") },
];
function pick(r: Role) { return { ar: ROLES[r].ar, en: ROLES[r].en }; }
/** A database role's name in the chosen language (the raw value if unknown). */
export const dbRoleName = (db: string, lang: "ar" | "en") => DB_ROLES.find((x) => x.db === db)?.[lang] ?? db;

