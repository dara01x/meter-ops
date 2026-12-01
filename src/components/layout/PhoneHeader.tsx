import { useLanguage } from "@/i18n/LanguageContext";
import { Avatar } from "./Avatar";

export function PhoneHeader({ userName }: { userName: string }) {
  const { t, toggle } = useLanguage();
  return (
    <header className="flex flex-none items-center gap-2.5 bg-navy px-3.5 py-3 text-white"
      style={{ paddingTop: "max(12px, env(safe-area-inset-top))" }}>
      <img src="/brand/logo-mark-light.svg" alt="" className="w-7" />
      <b className="min-w-0 flex-1 truncate text-[15px]">{t("appName")}</b>
      <button onClick={toggle} className="rounded-sm border border-white/30 px-2 py-0.5 text-xs">{t("switchLang")}</button>
      <Avatar text={userName} />
    </header>
  );
}
