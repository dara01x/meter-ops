import { Outlet, useNavigate, useParams } from "react-router-dom";
import { ROLES, type Role } from "@/app/roles";
import { isPageKey } from "@/app/pages";
import { useSession } from "@/app/session";
import { useLanguage } from "@/i18n/LanguageContext";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";
import { PhoneHeader } from "./PhoneHeader";
import { BottomTabs } from "./BottomTabs";
import { PreviewBar } from "./PreviewBar";
import { usePageText } from "./usePage";

// Computer (md and up): navy sidebar + top bar. Phone: navy header + bottom tab bar.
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

  const changeRole = (next: Role) => {
    setPreviewRole(next);
    navigate(`/${ROLES[next].menu[0]}`);
  };

  return (
    <div className="flex h-full flex-col">
      <PreviewBar onChange={changeRole} />
      <div className="grid min-h-0 flex-1 md:grid-cols-[236px_minmax(0,1fr)]">
        <div className="hidden min-h-0 md:flex md:flex-col">
          <Sidebar menu={r.menu} roleName={roleName} />
        </div>
        <div className="flex min-h-0 min-w-0 flex-col">
          <div className="md:hidden"><PhoneHeader userName={userName} /></div>
          <div className="hidden md:block"><TopBar title={title} userName={userName} roleName={roleName} /></div>
          <main className="min-h-0 flex-1 overflow-auto p-4 md:p-6">
            <Outlet />
          </main>
          <div className="md:hidden"><BottomTabs menu={r.menu} /></div>
        </div>
      </div>
    </div>
  );
}
