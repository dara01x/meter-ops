import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import type { Priority, TicketStatus } from "@/data/tickets";
import { Chip } from "@/pages/meters/meterBits";

/** Status → colours (the design's six). */
export const ST_CLS: Record<TicketStatus, string> = {
  open: "bg-[#fbe9e3] text-bad",
  assigned: "bg-[#e8f0fa] text-[#1d5a9c]",
  in_progress: "bg-[#fbf1de] text-[#8a5f13]",
  repaired: "bg-[#e5f3ea] text-ok",
  waiting_check: "bg-[#efe8f8] text-[#6a3fa0]",
  closed: "bg-paper-3 text-muted",
};

export function StatusChip({ s }: { s: TicketStatus }) {
  const { t } = useLanguage();
  return <Chip cls={`whitespace-normal ${ST_CLS[s]}`} text={t(`tcSt_${s}` as StringKey)} />;
}

export function PriorityChip({ p }: { p: Priority }) {
  const { t } = useLanguage();
  return p === "urgent" ? <Chip cls="bg-[#fbe9e3] text-bad" icon="alert" text={t("tcPr_urgent")} /> : <Chip cls="bg-paper-3 text-muted" text={t("tcPr_normal")} />;
}
