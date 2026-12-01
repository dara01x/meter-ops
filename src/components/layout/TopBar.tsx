import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";

// Computer top bar: the page title with a small trail under it, and the language switch.
export function TopBar({ title }: { title: string }) {
  const { t, toggle } = useLanguage();
  return (
    <header className="flex flex-none items-center gap-4 px-7 pb-2.5 pt-[18px]">
      <div className="min-w-0 flex-1">
        <h1 className="m-0 truncate text-[21px] font-bold leading-snug">{title}</h1>
        <div className="text-[12.5px] text-muted">{t("appName")} · {title}</div>
      </div>
      <button onClick={toggle}
        className="transition-soft inline-flex items-center gap-[7px] rounded-full border border-line bg-paper px-3.5 py-[7px] text-[13px] shadow-soft hover:border-navy-200">
        <Icon name="globe" className="h-4 w-4" />
        {t("switchLang")}
      </button>
    </header>
  );
}
