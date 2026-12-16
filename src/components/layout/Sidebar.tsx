import { Link, NavLink } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { PAGES, type PageKey } from "@/app/pages";
import { useLanguage } from "@/i18n/LanguageContext";
import { usePageText } from "./usePage";
import { Avatar } from "./Avatar";

type Props = {
  menu: PageKey[]; userName: string; roleName: string; avatarUrl: string | null; onSignOut: () => void;
  folded: boolean; onToggle: () => void;
};

// Navy gradient sidebar: logo, menu with icon tiles (gold tile on the current page), the person at the foot.
// Folded (2026-12-16): icons only, each page's name shows on hover; the button beside the logo folds and unfolds it.
export function Sidebar({ menu, userName, roleName, avatarUrl, onSignOut, folded, onToggle }: Props) {
  const { t } = useLanguage();
  const text = usePageText();
  const toggleLabel = folded ? t("expandMenu") : t("collapseMenu");
  const toggle = (
    <button onClick={onToggle} title={toggleLabel} aria-label={toggleLabel} aria-expanded={!folded}
      className="transition-soft grid h-[34px] w-[34px] flex-none place-items-center rounded-[10px] text-navy-200 hover:bg-white/[.08] hover:text-white">
      <Icon name="sidebar" className="h-[18px] w-[18px]" />
    </button>
  );

  return (
    <aside className={`relative flex min-h-0 flex-1 flex-col gap-1.5 overflow-hidden bg-gradient-to-b from-navy-800 via-navy to-navy-900 py-4 text-white ${folded ? "px-2.5" : "px-3"}`}>
      {folded ? (
        <div className="flex flex-col items-center gap-2 pb-3.5 pt-1">
          <span className="grid h-11 w-11 place-items-center rounded-ctl border border-white/10 bg-white/[.07]">
            <img src="/brand/logo-mark-light.svg" alt={t("appName")} className="h-auto w-7" />
          </span>
          {toggle}
        </div>
      ) : (
        <div className="flex items-center gap-3 px-1.5 pb-3.5 pt-1">
          <span className="grid h-11 w-11 flex-none place-items-center rounded-ctl border border-white/10 bg-white/[.07]">
            <img src="/brand/logo-mark-light.svg" alt="" className="h-auto w-7" />
          </span>
          <div className="min-w-0 flex-1">
            <b className="block text-[15px] leading-tight">{t("appName")}</b>
            <small className="block text-xs text-navy-200">{t("company")}</small>
          </div>
          {toggle}
        </div>
      )}
      {!folded && <div className="px-2.5 pb-1 pt-1.5 text-[11.5px] font-semibold text-navy-200">{t("menu")}</div>}
      <nav className="flex flex-1 flex-col gap-[3px] overflow-y-auto overflow-x-hidden">
        {menu.map((k) => (
          <NavLink key={k} to={`/${k}`} title={folded ? text(k).title : undefined} aria-label={folded ? text(k).title : undefined}
            className={({ isActive }) =>
              `transition-soft group flex items-center gap-[11px] rounded-ctl p-[7px_8px] text-[14.5px] ${folded ? "justify-center" : ""} ${
                isActive ? "bg-gold/[.14] font-semibold text-white" : "text-[#d7e1ec] hover:bg-white/[.06] hover:text-white"
              }`}>
            {({ isActive }) => (
              <>
                <span className={`grid h-[34px] w-[34px] flex-none place-items-center rounded-[10px] ${isActive ? "bg-gold text-navy" : "bg-white/[.05]"}`}>
                  <Icon name={PAGES[k].icon} />
                </span>
                {!folded && <span className="truncate">{text(k).title}</span>}
              </>
            )}
          </NavLink>
        ))}
      </nav>
      {folded ? (
        <div className="relative z-[1] mt-1.5 flex flex-col items-center gap-2 rounded-tile border border-white/[.08] bg-white/[.06] py-2.5">
          <Link to="/profile" title={`${userName} · ${t("myAccount")}`} aria-label={t("myAccount")} className="rounded-full hover:opacity-90">
            <Avatar text={userName} url={avatarUrl} />
          </Link>
          <button onClick={onSignOut} title={t("signOut")} aria-label={t("signOut")}
            className="transition-soft grid h-[34px] w-[34px] place-items-center rounded-[10px] bg-white/[.07] text-[#d7e1ec] hover:bg-white/[.14] hover:text-white">
            <Icon name="signOut" className="h-[17px] w-[17px]" />
          </button>
        </div>
      ) : (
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
      )}
    </aside>
  );
}
