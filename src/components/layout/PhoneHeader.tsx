import { Link } from "react-router-dom";
import { useLanguage } from "@/i18n/LanguageContext";
import { Avatar } from "./Avatar";
import { Icon } from "@/components/ui/Icon";
import { useHeaderActionValue } from "./HeaderAction";

// Phone header: rounded navy band with a gold line; under the top row, a greeting (first page) or the page title.
export function PhoneHeader({ userName, avatarUrl, heading, sub }: { userName: string; avatarUrl: string | null; heading: string; sub: string }) {
  const { t, toggle } = useLanguage();
  const action = useHeaderActionValue();
  return (
    <header className="relative flex-none overflow-hidden rounded-b-[26px] bg-gradient-to-br from-navy to-navy-600 px-4 pb-[18px] text-white"
      style={{ paddingTop: "max(14px, env(safe-area-inset-top))" }}>
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] bg-gradient-to-r from-transparent via-gold to-transparent" />
      <div className="flex items-center gap-2.5">
        <span className="grid h-9 w-9 place-items-center rounded-[11px] bg-white/[.08]">
          <img src="/brand/logo-mark-light.svg" alt="" className="w-[22px]" />
        </span>
        <b className="min-w-0 flex-1 truncate text-[14.5px]">{t("appName")}</b>
        <button onClick={toggle} className="rounded-full border border-white/[.18] bg-white/10 px-2.5 py-[3px] text-xs">{t("switchLang")}</button>
        <Link to="/profile" aria-label={t("myAccount")}><Avatar text={userName} url={avatarUrl} size={32} /></Link>
      </div>
      <div className="mt-3.5 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <b className="block text-[19px] leading-snug">{heading}</b>
          <span className="text-[12.5px] text-[#c9d6e4]">{sub}</span>
        </div>
        {action && (
          <button onClick={action.onClick} aria-label={action.label} title={action.label}
            className="grid h-11 w-11 flex-none place-items-center rounded-[14px] bg-gold text-navy shadow-[0_8px_18px_-8px_rgba(212,152,54,.8)]">
            <Icon name="plus" className="h-[22px] w-[22px]" />
          </button>
        )}
      </div>
    </header>
  );
}
