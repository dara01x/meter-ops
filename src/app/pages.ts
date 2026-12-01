import type { IconName } from "@/components/ui/Icon";

// Every page of the system, with the phase that builds it (PLAN.md section 6).
export type PageKey =
  | "home" | "tasks" | "teams" | "network" | "map" | "today" | "mine" | "profile"
  | "review" | "records" | "meters" | "hexing" | "tickets" | "dashboards" | "stock"
  | "users" | "lists" | "settings";

type PageInfo = { icon: IconName; phase: number; ar: [string, string]; en: [string, string] };

export const PAGES: Record<PageKey, PageInfo> = {
  home: { icon: "home", phase: 3, ar: ["الرئيسية", "ملخص عملك اليوم حسب دورك."], en: ["Home", "A summary of your work today, by role."] },
  tasks: { icon: "tasks", phase: 9, ar: ["المهام", "إنشاء مهام التركيب اليومية وتوزيعها على الفرق."], en: ["Tasks", "Create the daily installation tasks and give them to teams."] },
  teams: { icon: "teams", phase: 5, ar: ["الفرق", "الفرق والمشرفون."], en: ["Teams", "Teams and their supervisors."] },
  network: { icon: "network", phase: 7, ar: ["الشبكة", "المحطات والمغذيات والمحولات والبيوت."], en: ["Network", "Substations, feeders, transformers and houses."] },
  map: { icon: "map", phase: 8, ar: ["الخريطة", "الشبكة والعدادات على الخريطة."], en: ["Map", "The network and meters on the map."] },
  today: { icon: "today", phase: 11, ar: ["مهام اليوم", "مهامك لهذا اليوم وبيوتها."], en: ["Today's tasks", "Your tasks for today and their houses."] },
  mine: { icon: "records", phase: 14, ar: ["سجلاتي", "التركيبات التي أرسلتها وحالتها."], en: ["My records", "The installations you sent and their status."] },
  profile: { icon: "user", phase: 2, ar: ["حسابي", "اسمك وفريقك وتغيير كلمة المرور."], en: ["My account", "Your name, team and password."] },
  review: { icon: "review", phase: 18, ar: ["المراجعة", "مراجعة السجلات وقبولها أو إرجاعها."], en: ["Review", "Check records, accept or return them."] },
  records: { icon: "records", phase: 18, ar: ["السجلات", "كل التركيبات مع البحث والتصفية."], en: ["Records", "All installations, with search and filters."] },
  meters: { icon: "meters", phase: 23, ar: ["العدادات", "الحالات الأربع لكل عداد."], en: ["Meters", "The four statuses of each meter."] },
  hexing: { icon: "hexing", phase: 21, ar: ["هيكسنغ", "تصدير واستيراد ملفات Excel."], en: ["HEXING", "Export and import the Excel files."] },
  tickets: { icon: "tickets", phase: 25, ar: ["التذاكر", "تذاكر الأعطال من الفتح إلى الإغلاق."], en: ["Tickets", "Repair tickets from open to closed."] },
  dashboards: { icon: "dashboards", phase: 28, ar: ["لوحات المتابعة", "أرقام وتقدم العمل مع تصدير Excel."], en: ["Dashboards", "Figures and progress, with Excel export."] },
  stock: { icon: "stock", phase: 27, ar: ["المخزن", "حركة العدادات من المخزن إلى التركيب."], en: ["Stock", "Meters from the warehouse to installed."] },
  users: { icon: "teams", phase: 4, ar: ["المستخدمون", "الحسابات والأدوار."], en: ["Users", "Accounts and roles."] },
  lists: { icon: "lists", phase: 5, ar: ["القوائم", "الفرق والمغذيات والمحولات."], en: ["Lists", "Teams, feeders and transformers."] },
  settings: { icon: "settings", phase: 4, ar: ["الإعدادات", "إعدادات النظام."], en: ["Settings", "System settings."] },
};

export const isPageKey = (k: string | undefined): k is PageKey => !!k && k in PAGES;
