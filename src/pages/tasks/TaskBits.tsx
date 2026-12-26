import { useLanguage } from "@/i18n/LanguageContext";
import type { Priority, TaskStatus } from "@/data/tasks";

const PR = { normal: ["prNormal", "bg-paper-2 text-muted"], high: ["prHigh", "bg-[#fbf1de] text-[#8a5f13]"], urgent: ["prUrgent", "bg-[#fbe9e3] text-[#a4402c]"] } as const;
const ST = {
  waiting: ["stWaiting", "bg-[#eeedfb] text-[#5a52b5]"], assigned: ["stAssigned", "bg-[#e7f0fa] text-[#2563a8]"],
  in_progress: ["stInProgress", "bg-[#fbf1de] text-[#8a5f13]"], done: ["stDone", "bg-[#e5f3ea] text-[#2c8650]"],
  cancelled: ["stCancelled", "bg-[#eef0f3] text-muted"],
} as const;
/** The board's column colour for each status. */
export const STATUS_COLOR = { waiting: "#5a52b5", assigned: "#2563a8", in_progress: "#d49836", done: "#2c8650", cancelled: "#8a95a3" } as const;

export function PriorityPill({ p }: { p: Priority }) {
  const { t } = useLanguage();
  return <span className={`whitespace-nowrap rounded-full px-2.5 py-[3px] text-xs font-semibold ${PR[p][1]}`}>{t(PR[p][0])}</span>;
}
export function StatusPill({ s }: { s: TaskStatus }) {
  const { t } = useLanguage();
  return <span className={`whitespace-nowrap rounded-full px-2.5 py-[3px] text-xs font-semibold ${ST[s][1]}`}>{t(ST[s][0])}</span>;
}

const PR_DOT = { normal: ["prNormal", "text-muted", "bg-[#a6b2c0]"], high: ["prHigh", "text-[#8a5f13]", "bg-gold"], urgent: ["prUrgent", "text-[#a4402c]", "bg-[#d0553c]"] } as const;
/** Priority as a small dot and a word (board cards). */
export function PriorityDot({ p }: { p: Priority }) {
  const { t } = useLanguage();
  return <span className={`inline-flex items-center gap-1.5 text-[11.5px] font-semibold ${PR_DOT[p][1]}`}><i className={`h-[7px] w-[7px] rounded-full ${PR_DOT[p][2]}`} />{t(PR_DOT[p][0])}</span>;
}

/** "1 / 20": meters installed of the meters wanted; green when all are in. */
export function Count({ n, of, className = "" }: { n: number; of: number; className?: string }) {
  return <span dir="ltr" className={`whitespace-nowrap tabular-nums text-muted ${className}`}><b className={n >= of ? "text-ok" : "text-ink"}>{n}</b> / {of}</span>;
}
export function CountBar({ n, of, className = "h-2" }: { n: number; of: number; className?: string }) {
  return <span className={`block overflow-hidden rounded-full bg-paper-3 ${className}`} aria-hidden="true"><i className={`block h-full rounded-full ${n >= of ? "bg-ok" : "bg-gold"}`} style={{ width: `${Math.min(100, (n / of) * 100)}%` }} /></span>;
}
