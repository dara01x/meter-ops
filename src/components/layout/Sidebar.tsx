import { NavLink } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { PAGES, type PageKey } from "@/app/pages";
import { useLanguage } from "@/i18n/LanguageContext";
import { usePageText } from "./usePage";

export function Sidebar({ menu, roleName }: { menu: PageKey[]; roleName: string }) {
  const { t } = useLanguage();
  const text = usePageText();
  return (
    <aside className="flex min-h-0 flex-1 flex-col bg-navy text-white">
      <div className="flex items-center gap-2.5 border-b border-white/10 px-4 pb-3.5 pt-4">
        <img src="/brand/logo-mark-light.svg" alt="" className="h-auto w-[34px]" />
        <div className="min-w-0">
          <b className="block text-[15px] leading-tight">{t("appName")}</b>
          <small className="block text-[11.5px] text-navy-200">{t("company")}</small>
        </div>
      </div>
      <nav className="flex flex-1 flex-col gap-0.5 overflow-auto px-2 py-2.5">
        {menu.map((k) => (
          <NavLink key={k} to={`/${k}`}
            className={({ isActive }) =>
              `transition-soft flex items-center gap-2.5 rounded-sm border-s-[3px] px-2.5 py-2 text-[14.5px] ${
                isActive ? "border-gold bg-navy-700 text-white" : "border-transparent text-[#dfe7f0] hover:bg-navy-700"
              }`}>
            <Icon name={PAGES[k].icon} />
            {text(k).title}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-white/10 px-4 py-3 text-xs text-navy-200">{roleName}</div>
    </aside>
  );
}
