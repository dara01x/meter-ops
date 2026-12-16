import { useState } from "react";
import { Outlet, useParams } from "react-router-dom";
import { ROLES } from "@/app/roles";
import { isPageKey } from "@/app/pages";
import { usePerson, useSession } from "@/app/session";
import { useLanguage } from "@/i18n/LanguageContext";
import { iraqDate } from "@/lib/dates";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";
import { PhoneHeader } from "./PhoneHeader";
import { BottomTabs } from "./BottomTabs";
import { usePageText } from "./usePage";
import { firstName, greetingKey } from "./greeting";
import { HeaderActionProvider } from "./HeaderAction";
import { OutboxRunner } from "./OutboxRunner";

// Computer (md and up): navy sidebar + top bar. Phone: rounded navy header + floating bottom tabs.
export function AppShell() {
  const { lang, t } = useLanguage();
  const person = usePerson();
  const { signOut } = useSession();
  const { page } = useParams();
  const text = usePageText();
  const r = ROLES[person.role];
  const roleName = r[lang];
  const title = isPageKey(page) ? text(page).title : "";
  const isFirst = page === r.menu[0];
  const comma = lang === "ar" ? "، " : ", ";
  // Computer only: the sidebar can be folded to its icons; the choice is kept on this device.
  const [folded, setFolded] = useState(() => localStorage.getItem("sidebarFolded") === "1");
  const toggleFold = () => {
    setFolded((f) => { localStorage.setItem("sidebarFolded", f ? "0" : "1"); return !f; });
    // The map listens to window size only; tell it the space changed once the sidebar has moved.
    setTimeout(() => window.dispatchEvent(new Event("resize")), 220);
  };

  return (
    <HeaderActionProvider>
    <OutboxRunner userId={person.id} />
    <div className={`grid h-full transition-[grid-template-columns] duration-200 ${folded ? "md:grid-cols-[76px_minmax(0,1fr)]" : "md:grid-cols-[260px_minmax(0,1fr)]"}`}>
      <div className="hidden min-h-0 md:flex md:flex-col">
        <Sidebar menu={r.menu} userName={person.name} roleName={roleName} avatarUrl={person.avatarUrl} onSignOut={signOut} folded={folded} onToggle={toggleFold} />
      </div>
      <div className="flex min-h-0 min-w-0 flex-col">
        <div className="md:hidden">
          <PhoneHeader userName={person.name} avatarUrl={person.avatarUrl}
            heading={isFirst ? `${t(greetingKey())}${comma}${firstName(person.name)}` : title}
            sub={isFirst ? iraqDate(lang) : roleName} />
        </div>
        <div className="hidden md:block"><TopBar title={title} /></div>
        {/* The map fills the whole area (on a phone it runs under the floating tabs). */}
        <main className={page === "map" && person.role !== "supervisor" ? "relative min-h-0 flex-1 overflow-hidden md:px-7 md:pb-7 md:pt-2" : "min-h-0 flex-1 overflow-auto px-3.5 pb-28 pt-4 md:px-7 md:pb-7 md:pt-2"}>
          <Outlet />
        </main>
        <div className="md:hidden"><BottomTabs menu={r.menu} onSignOut={signOut} /></div>
      </div>
    </div>
    </HeaderActionProvider>
  );
}
