import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useParams } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { isPageKey } from "@/app/pages";
import { ROLES } from "@/app/roles";
import { usePerson, useSession } from "@/app/session";
import { useLanguage } from "@/i18n/LanguageContext";
import { HomePage } from "@/pages/HomePage";
import { PlaceholderPage } from "@/pages/PlaceholderPage";
import { SignInPage } from "@/pages/auth/SignInPage";
import { LockedPage } from "@/pages/LockedPage";
import { AccountPage } from "@/pages/AccountPage";
import { UsersPage } from "@/pages/users/UsersPage";
import { ListsPage } from "@/pages/lists/ListsPage";
import { TasksPage } from "@/pages/tasks/TasksPage";
import { TodayPage } from "@/pages/field/TodayPage";
import { NetworkPage } from "@/pages/network/NetworkPage";
import { HexingPage } from "@/pages/hexing/HexingPage";
import { MetersPage } from "@/pages/meters/MetersPage";
import { TicketsPage } from "@/pages/tickets/TicketsPage";
import { ReviewPage } from "@/pages/review/ReviewPage";
import { PaymentsPage } from "@/pages/payments/PaymentsPage";
import { SurveyPage } from "@/pages/survey/SurveyPage";
import { SurveysPage } from "@/pages/survey/SurveysPage";
import { StockPage } from "@/pages/stock/StockPage";
import { DashboardsPage } from "@/pages/dashboards/DashboardsPage";

// The map and its library load only when the map is opened (keeps the rest of the app light).
const MapPage = lazy(() => import("@/pages/map/MapPage"));

function PageRoute() {
  const { page } = useParams();
  const { role } = usePerson();
  const menu = ROLES[role].menu;
  // An unknown address goes to the role's first page; another role's page shows the lock screen.
  // (The data itself is locked by the database: every table's rules check the role with private.has_role.)
  if (!isPageKey(page)) return <Navigate to={`/${menu[0]}`} replace />;
  // My account is everyone's (the photo and name in the sidebar/header open it), in their menu or not.
  if (page === "profile") return <AccountPage />;
  if (!menu.includes(page)) return <LockedPage page={page} />;
  if (page === "users") return <UsersPage />;
  if (page === "lists") return <ListsPage />;
  if (page === "tasks") return <TasksPage />;
  if (page === "today") return <TodayPage />;
  if (page === "network") return <NetworkPage />;
  if (page === "review") return <ReviewPage />;
  if (page === "records" || page === "mine") return <ReviewPage readOnly />;
  if (page === "payments") return <PaymentsPage />;
  if (page === "survey") return <SurveyPage />;
  if (page === "surveys") return <SurveysPage />;
  if (page === "hexing") return <HexingPage />;
  if (page === "meters") return <MetersPage />;
  if (page === "tickets") return <TicketsPage />;
  if (page === "stock") return <StockPage />;
  if (page === "dashboards") return <DashboardsPage />;
  // The field supervisor's map comes with their tasks (phase 12); the network is not theirs to read yet.
  if (page === "map" && role !== "supervisor") return <Suspense fallback={<div className="h-full animate-pulse rounded-card bg-paper-3" />}><MapPage /></Suspense>;
  if (page === menu[0]) return <HomePage page={page} />;
  return <PlaceholderPage page={page} />;
}

function FirstPage() {
  const { role } = usePerson();
  return <Navigate to={`/${ROLES[role].menu[0]}`} replace />;
}

function Splash() {
  const { t } = useLanguage();
  return (
    <div className="grid h-full place-items-center bg-gradient-to-br from-navy-800 via-navy to-navy-900">
      <div className="flex flex-col items-center gap-4 text-navy-200">
        <img src="/brand/logo-mark-light.svg" alt="" className="w-14 animate-pulse" />
        <span className="text-sm">{t("loading")}</span>
      </div>
    </div>
  );
}

export function App() {
  const session = useSession();
  if (session.status === "loading") return <Splash />;
  if (session.status === "signedOut") return <SignInPage notice={session.notice} />;
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<FirstPage />} />
        <Route path=":page" element={<PageRoute />} />
      </Route>
    </Routes>
  );
}
