import { NavLink, useLocation } from "react-router-dom";
import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { PAGES, type PageKey } from "@/app/pages";
import { HUES } from "@/app/hues";
import { splitTabs } from "@/app/roles";
import { useLanguage } from "@/i18n/LanguageContext";
import { usePageText } from "./usePage";

function Tab({ icon, label, on }: { icon: Parameters<typeof Icon>[0]["name"]; label: string; on: boolean }) {
  return (
    <span className={`flex flex-col items-center gap-[3px] px-0.5 py-1.5 text-[11px] ${on ? "font-semibold text-navy" : "text-muted"}`}>
      <span className={`grid h-[30px] w-11 place-items-center rounded-full ${on ? "bg-navy text-gold" : ""}`}>
        <Icon name={icon} className="h-[21px] w-[21px]" />
      </span>
      {label}
    </span>
  );
}

// Phone: a floating rounded tab bar (up to 4 tabs; otherwise 3 + "More", which opens a rounded sheet).
export function BottomTabs({ menu, onSignOut }: { menu: PageKey[]; onSignOut: () => void }) {
  const { t } = useLanguage();
  const text = usePageText();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const split = splitTabs(menu);
  // Sign out lives under "More", so a role whose menu fits in 4 tabs shows 3 tabs + More.
  const { tabs, more } = split.more.length ? split : { tabs: menu.slice(0, 3), more: menu.slice(3) };
  const moreActive = more.some((k) => pathname === `/${k}`);
  const cols = tabs.length + 1;

  return (
    <>
      <nav className="fixed inset-x-2.5 z-10 grid rounded-[22px] border border-line bg-paper/95 p-1.5 shadow-float backdrop-blur"
        style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, bottom: "max(12px, env(safe-area-inset-bottom))" }}>
        {tabs.map((k) => (
          <NavLink key={k} to={`/${k}`}>{({ isActive }) => <Tab icon={PAGES[k].icon} label={text(k).title} on={isActive} />}</NavLink>
        ))}
        <button onClick={() => setOpen(true)} aria-expanded={open}><Tab icon="more" label={t("more")} on={moreActive} /></button>
      </nav>
      {open && (
        <div className="fixed inset-0 z-20">
          <div className="absolute inset-0 bg-navy-900/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 rounded-t-[26px] bg-paper px-3.5 pt-2.5 shadow-[0_-10px_30px_rgba(3,20,42,.2)]"
            style={{ paddingBottom: "max(18px, env(safe-area-inset-bottom))" }}>
            <div className="mx-auto mb-3 mt-1 h-1 w-10 rounded bg-line" />
            {more.map((k) => {
              const h = HUES[PAGES[k].hue];
              return (
                <NavLink key={k} to={`/${k}`} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-tile px-2 py-[9px] text-[15px] hover:bg-paper-2">
                  <span className="grid h-[38px] w-[38px] place-items-center rounded-ctl" style={{ background: h.tint, color: h.color }}><Icon name={PAGES[k].icon} className="h-[19px] w-[19px]" /></span>
                  {text(k).title}
                </NavLink>
              );
            })}
            <button onClick={() => { setOpen(false); onSignOut(); }} className="flex w-full items-center gap-3 rounded-tile px-2 py-[9px] text-[15px] hover:bg-paper-2">
              <span className="grid h-[38px] w-[38px] place-items-center rounded-ctl" style={{ background: HUES.coral.tint, color: HUES.coral.color }}><Icon name="signOut" className="h-[19px] w-[19px]" /></span>
              {t("signOut")}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
