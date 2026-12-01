import { Navigate, Route, Routes, useParams } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { isPageKey } from "@/app/pages";
import { ROLES } from "@/app/roles";
import { useSession } from "@/app/session";
import { HomePage } from "@/pages/HomePage";
import { PlaceholderPage } from "@/pages/PlaceholderPage";

function PageRoute() {
  const { page } = useParams();
  const { role } = useSession();
  const menu = ROLES[role].menu;
  // A page that is not in this role's menu goes to the role's first page (the real lock comes in phase 3).
  if (!isPageKey(page) || !menu.includes(page)) return <Navigate to={`/${menu[0]}`} replace />;
  if (page === menu[0]) return <HomePage page={page} />;
  return <PlaceholderPage page={page} />;
}

function FirstPage() {
  const { role } = useSession();
  return <Navigate to={`/${ROLES[role].menu[0]}`} replace />;
}

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<FirstPage />} />
        <Route path=":page" element={<PageRoute />} />
      </Route>
    </Routes>
  );
}
