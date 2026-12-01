import { Outlet, useNavigate, useParams } from "react-router-dom";
import { ROLES, type Role } from "@/app/roles";
import { isPageKey } from "@/app/pages";
import { useSession } from "@/app/session";
import { useLanguage } from "@/i18n/LanguageContext";
import { iraqDate } from "@/lib/dates";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";
import { PhoneHeader } from "./PhoneHeader";
import { BottomTabs } from "./BottomTabs";
import { PreviewBar } from "./PreviewBar";
import { usePageText } from "./usePage";
import { firstName, greetingKey } from "./greeting";

// Computer (md and up): navy sidebar + top bar. Phone: rounded navy header + floating bottom tabs.
export function AppShell() {
  const { lang, t } = useLanguage();
  const { role, name, setPreviewRole } = useSession();
  const { page } = useParams();
  const navigate = useNavigate();
  const text = usePageText();
  const r = ROLES[role];
  const roleName = r[lang];
  const userName = name ?? t("previewUser");
  const title = isPageKey(page) ? text(page).title : "";
  const isFirst = page === r.menu[0];
  const comma = lang === "ar" ? "، " : ", ";

  const changeRole = (next: Role) => {
    setPreviewRole(next);
    navigate(`/${ROLES[next].menu[0]}`);
  };

  return (
    <div className="flex h-full flex-col">
      <PreviewBar onChange={changeRole} />
      <div className="grid min-h-0 flex-1 md:grid-cols-[260px_minmax(0,1fr)]">
        <div className="hidden min-h-0 md:flex md:flex-col">
          <Sidebar menu={r.menu} userName={userName} roleName={roleName} />
        </div>
        <div className="flex min-h-0 min-w-0 flex-col">
          <div className="md:hidden">
            <PhoneHeader userName={userName}
              heading={isFirst ? `${t(greetingKey())}${comma}${firstName(userName)}` : title}
              sub={isFirst ? iraqDate(lang) : roleName} />
          </div>
          <div className="hidden md:block"><TopBar title={title} /></div>
          <main className="min-h-0 flex-1 overflow-auto px-3.5 pb-28 pt-4 md:px-7 md:pb-7 md:pt-2">
            <Outlet />
          </main>
          <div className="md:hidden"><BottomTabs menu={r.menu} /></div>
        </div>
      </div>
    </div>
  );
}
