import { Link, NavLink } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { PAGES, type PageKey } from "@/app/pages";
import { useLanguage } from "@/i18n/LanguageContext";
import { usePageText } from "./usePage";
import { Avatar } from "./Avatar";

// Navy gradient sidebar: logo, menu with icon tiles (gold tile on the current page), the person at the foot.
export function Sidebar({ menu, userName, roleName, avatarUrl, onSignOut }: { menu: PageKey[]; userName: string; roleName: string; avatarUrl: string | null; onSignOut: () => void }) {
  const { t } = useLanguage();
  const text = usePageText();
  return (
    <aside className="relative flex min-h-0 flex-1 flex-col gap-1.5 overflow-hidden bg-gradient-to-b from-navy-800 via-navy to-navy-900 px-3 py-4 text-white">
      <div className="flex items-center gap-3 px-1.5 pb-3.5 pt-1">
        <span className="grid h-11 w-11 flex-none place-items-center rounded-ctl border border-white/10 bg-white/[.07]">
          <img src="/brand/logo-mark-light.svg" alt="" className="h-auto w-7" />
        </span>
        <div className="min-w-0">
          <b className="block text-[15px] leading-snug">{t("appName")}</b>
          <small className="block text-xs text-navy-200">{t("company")}</small>
        </div>
      </div>
      <div className="px-2.5 pb-1 pt-1.5 text-[11.5px] font-semibold text-navy-200">{t("menu")}</div>
      <nav className="flex flex-1 flex-col gap-[3px] overflow-auto">
        {menu.map((k) => (
          <NavLink key={k} to={`/${k}`}
            className={({ isActive }) =>
              `transition-soft group flex items-center gap-[11px] rounded-ctl p-[7px_8px] text-[14.5px] ${
                isActive ? "bg-gold/[.14] font-semibold text-white" : "text-[#d7e1ec] hover:bg-white/[.06] hover:text-white"
              }`}>
            {({ isActive }) => (
              <>
                <span className={`grid h-[34px] w-[34px] flex-none place-items-center rounded-[10px] ${isActive ? "bg-gold text-navy" : "bg-white/[.05]"}`}>
                  <Icon name={PAGES[k].icon} />
                </span>
                {text(k).title}
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="relative z-[1] mt-1.5 flex items-center gap-2.5 rounded-tile border border-white/[.08] bg-white/[.06] p-2.5">
        <Link to="/profile" title={t("myAccount")} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[10px] hover:opacity-90">
          <Avatar text={userName} url={avatarUrl} />
          <span className="min-w-0 flex-1 leading-tight">
            <b className="block truncate text-[13.5px]">{userName}</b>
            <small className="text-xs text-navy-200">{roleName}</small>
          </span>
        </Link>
        <button onClick={onSignOut} title={t("signOut")} aria-label={t("signOut")}
          className="transition-soft grid h-[34px] w-[34px] flex-none place-items-center rounded-[10px] bg-white/[.07] text-[#d7e1ec] hover:bg-white/[.14] hover:text-white">
          <Icon name="signOut" className="h-[17px] w-[17px]" />
        </button>
      </div>
    </aside>
  );
}
