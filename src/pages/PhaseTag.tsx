import { useLanguage } from "@/i18n/LanguageContext";

export function PhaseTag({ phase }: { phase: number }) {
  const { t } = useLanguage();
  return (
    <span className="self-start rounded-sm bg-gold-100 px-1.5 py-px text-[11.5px] font-semibold text-gold-700">
      {t("builtIn")} {phase}
    </span>
  );
}
