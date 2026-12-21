import type { IconName } from "@/components/ui/Icon";
import type { Hue } from "./hues";

// Every page of the system, with the phase that builds it (PLAN.md section 6).
export type PageKey =
  | "home" | "tasks" | "teams" | "network" | "map" | "today" | "mine" | "profile"
  | "review" | "records" | "meters" | "hexing" | "tickets" | "dashboards" | "stock"
  | "users" | "lists" | "settings" | "payments" | "survey" | "surveys";

type PageInfo = { icon: IconName; hue: Hue; phase: number; ar: [string, string]; en: [string, string] };

export const PAGES: Record<PageKey, PageInfo> = {
  home: { hue: "blue", icon: "home", phase: 3, ar: ["الرئيسية", "ملخص عملك اليوم حسب دورك."], en: ["Home", "A summary of your work today, by role."] },
  tasks: { hue: "blue", icon: "tasks", phase: 9, ar: ["المهام", "إنشاء مهام التركيب اليومية وتوزيعها على الفرق."], en: ["Tasks", "Create the daily installation tasks and give them to teams."] },
  teams: { hue: "violet", icon: "teams", phase: 5, ar: ["الفرق", "الفرق والمشرفون."], en: ["Teams", "Teams and their supervisors."] },
  network: { hue: "teal", icon: "network", phase: 6, ar: ["الشبكة", "المحطات والمغذيات والمحولات والبيوت."], en: ["Network", "Substations, feeders, transformers and houses."] },
  map: { hue: "green", icon: "map", phase: 8, ar: ["الخريطة", "الشبكة والعدادات على الخريطة."], en: ["Map", "The network and meters on the map."] },
  today: { hue: "blue", icon: "today", phase: 11, ar: ["مهام اليوم", "مهامك لهذا اليوم وبيوتها."], en: ["Today's tasks", "Your tasks for today and their houses."] },
  mine: { hue: "gold", icon: "records", phase: 14, ar: ["سجلاتي", "التركيبات التي أرسلتها وحالتها."], en: ["My records", "The installations you sent and their status."] },
  profile: { hue: "slate", icon: "user", phase: 4, ar: ["حسابي", "اسمك وفريقك وتغيير كلمة المرور."], en: ["My account", "Your name, team and password."] },
  review: { hue: "green", icon: "review", phase: 18, ar: ["المراجعة", "مراجعة السجلات وقبولها أو إرجاعها."], en: ["Review", "Check records, accept or return them."] },
  records: { hue: "gold", icon: "records", phase: 18, ar: ["السجلات", "كل التركيبات مع البحث والتصفية."], en: ["Records", "All installations, with search and filters."] },
  meters: { hue: "teal", icon: "meters", phase: 23, ar: ["العدادات", "الحالات الأربع لكل عداد."], en: ["Meters", "The four statuses of each meter."] },
  hexing: { hue: "violet", icon: "hexing", phase: 21, ar: ["هيكسنغ", "تصدير واستيراد ملفات Excel."], en: ["HEXING", "Export and import the Excel files."] },
  tickets: { hue: "coral", icon: "tickets", phase: 25, ar: ["التذاكر", "تذاكر الأعطال من الفتح إلى الإغلاق."], en: ["Tickets", "Repair tickets from open to closed."] },
  dashboards: { hue: "blue", icon: "dashboards", phase: 28, ar: ["لوحات المتابعة", "أرقام وتقدم العمل مع تصدير Excel."], en: ["Dashboards", "Figures and progress, with Excel export."] },
  stock: { hue: "gold", icon: "stock", phase: 27, ar: ["المخزن", "حركة العدادات من المخزن إلى التركيب."], en: ["Stock", "Meters from the warehouse to installed."] },
  users: { hue: "violet", icon: "teams", phase: 4, ar: ["المستخدمون", "الحسابات والأدوار."], en: ["Users", "Accounts and roles."] },
  lists: { hue: "teal", icon: "lists", phase: 5, ar: ["القوائم", "الفرق والمغذيات والمحولات."], en: ["Lists", "Teams, feeders and transformers."] },
  payments: { hue: "gold", icon: "cash", phase: 31, ar: ["الدفعات", "دفعات زبائن التجاوز: المسدد والمتبقي والمتأخر."], en: ["Payments", "Encroachment customers' payments: paid, left and late."] },
  survey: { hue: "coral", icon: "house", phase: 32, ar: ["مسح البيوت", "مسح كل بيت قبل فريق التركيب."], en: ["House survey", "Survey each house before the install team."] },
  surveys: { hue: "coral", icon: "house", phase: 32, ar: ["مسح الجابي", "نتائج مسح البيوت على الخريطة."], en: ["Collector surveys", "The house surveys on a map."] },
  settings: { hue: "slate", icon: "settings", phase: 4, ar: ["الإعدادات", "إعدادات النظام."], en: ["Settings", "System settings."] },
};

export const isPageKey = (k: string | undefined): k is PageKey => !!k && k in PAGES;
