import { useLanguage } from "@/i18n/LanguageContext";
import type { StockStatus } from "@/data/stock";
import { Chip } from "@/pages/meters/meterBits";

/** Status → colours and icon (the design's four). */
export const SK_CLS: Record<StockStatus, [string, string | undefined]> = {
  warehouse: ["bg-[#e5f3ea] text-ok", undefined],
  team: ["bg-[#e8f0fa] text-[#1d5a9c]", undefined],
  installed: ["bg-paper-3 text-navy", "check"],
  damaged: ["bg-[#fbe9e3] text-bad", "alert"],
};

export function StockChip({ s }: { s: StockStatus }) {
  const { t } = useLanguage();
  const [cls, ic] = SK_CLS[s];
  return <Chip cls={cls} icon={ic} text={t(`skSt_${s}`)} />;
}
