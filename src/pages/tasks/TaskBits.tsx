import { useLanguage } from "@/i18n/LanguageContext";
import type { Priority, TaskStatus } from "@/data/tasks";

const PR = { normal: ["prNormal", "bg-paper-2 text-muted"], high: ["prHigh", "bg-[#fbf1de] text-[#8a5f13]"], urgent: ["prUrgent", "bg-[#fbe9e3] text-[#a4402c]"] } as const;
const ST = { waiting: ["stWaiting", "bg-[#eeedfb] text-[#5a52b5]"], cancelled: ["stCancelled", "bg-[#eef0f3] text-muted"] } as const;

export function PriorityPill({ p }: { p: Priority }) {
  const { t } = useLanguage();
  return <span className={`whitespace-nowrap rounded-full px-2.5 py-[3px] text-xs font-semibold ${PR[p][1]}`}>{t(PR[p][0])}</span>;
}
export function StatusPill({ s }: { s: TaskStatus }) {
  const { t } = useLanguage();
  return <span className={`whitespace-nowrap rounded-full px-2.5 py-[3px] text-xs font-semibold ${ST[s][1]}`}>{t(ST[s][0])}</span>;
}
