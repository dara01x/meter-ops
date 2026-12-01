import { NavLink, useLocation } from "react-router-dom";
import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { PAGES, type PageKey } from "@/app/pages";
import { splitTabs } from "@/app/roles";
import { useLanguage } from "@/i18n/LanguageContext";
import { usePageText } from "./usePage";

const tabClass = (on: boolean) =>
  `flex flex-col items-center gap-0.5 border-t-[3px] px-0.5 pb-2.5 pt-2 text-[11.5px] ${
    on ? "border-gold font-semibold text-navy" : "border-transparent text-muted"
  }`;

export function BottomTabs({ menu }: { menu: PageKey[] }) {
  const { t } = useLanguage();
  const text = usePageText();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const { tabs, more } = splitTabs(menu);
  const moreActive = more.some((k) => pathname === `/${k}`);
  const cols = tabs.length + (more.length ? 1 : 0);

  return (
    <>
      <nav className="grid flex-none border-t border-line bg-paper" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, paddingBottom: "env(safe-area-inset-bottom)" }}>
        {tabs.map((k) => (
          <NavLink key={k} to={`/${k}`} className={({ isActive }) => tabClass(isActive)}>
            <Icon name={PAGES[k].icon} className="h-[22px] w-[22px]" />
            {text(k).title}
          </NavLink>
        ))}
        {more.length > 0 && (
          <button className={tabClass(moreActive)} onClick={() => setOpen(true)} aria-expanded={open}>
            <Icon name="more" className="h-[22px] w-[22px]" />
            {t("more")}
          </button>
        )}
      </nav>
      {open && (
        <div className="fixed inset-0 z-20">
          <div className="absolute inset-0 bg-navy-900/35" onClick={() => setOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 border-t border-line bg-paper px-2.5 pt-2.5 shadow-[0_-6px_24px_rgba(3,20,42,.18)]"
            style={{ paddingBottom: "max(14px, env(safe-area-inset-bottom))" }}>
            {more.map((k) => (
              <NavLink key={k} to={`/${k}`} onClick={() => setOpen(false)}
                className="flex items-center gap-3 rounded-sm px-2.5 py-3 text-[15px] hover:bg-paper-2">
                <span className="text-navy-500"><Icon name={PAGES[k].icon} className="h-5 w-5" /></span>
                {text(k).title}
              </NavLink>
            ))}
            <button title={t("signOutLater")} className="flex w-full items-center gap-3 rounded-sm px-2.5 py-3 text-[15px] hover:bg-paper-2">
              <span className="text-navy-500"><Icon name="signOut" className="h-5 w-5" /></span>
              {t("signOut")}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
