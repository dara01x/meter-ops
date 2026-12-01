import { HUES } from "@/app/hues";
import { PAGES, type PageKey } from "@/app/pages";
import { useLanguage } from "@/i18n/LanguageContext";

export function PhasePill({ page, long = false }: { page: PageKey; long?: boolean }) {
  const { t } = useLanguage();
  const h = HUES[PAGES[page].hue];
  return (
    <span className="self-start rounded-full px-2.5 py-[3px] text-[11.5px] font-semibold" style={{ background: h.tint, color: h.color }}>
      {t(long ? "builtInPhase" : "phase")} {PAGES[page].phase}
    </span>
  );
}
