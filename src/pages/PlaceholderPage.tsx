import { Link } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { HUES } from "@/app/hues";
import { PAGES, type PageKey } from "@/app/pages";
import { ROLES } from "@/app/roles";
import { useSession } from "@/app/session";
import { useLanguage } from "@/i18n/LanguageContext";
import { usePageText } from "@/components/layout/usePage";
import { PhasePill } from "./PhasePill";

// Shown for every page not built yet: what it will hold, the phase that builds it, and a way back.
export function PlaceholderPage({ page, showBack = true }: { page: PageKey; showBack?: boolean }) {
  const { t } = useLanguage();
  const { role } = useSession();
  const { title, about } = usePageText()(page);
  const h = HUES[PAGES[page].hue];
  return (
    <div className="mx-auto mt-6 flex max-w-[520px] flex-col items-center rounded-hero border border-line bg-paper px-7 py-8 text-center shadow-soft md:mt-8">
      <span className="mb-3.5 grid h-[72px] w-[72px] place-items-center rounded-[22px]" style={{ background: h.tint, color: h.color }}>
        <Icon name={PAGES[page].icon} className="h-8 w-8" />
      </span>
      <h2 className="m-0 mb-1.5 text-[19px] font-bold">{title}</h2>
      <p className="m-0 mb-3.5 text-muted">{about}</p>
      <PhasePill page={page} long />
      {showBack && (
        <Link to={`/${ROLES[role].menu[0]}`} className="transition-soft mt-4 inline-flex items-center gap-2 rounded-ctl bg-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy-700">
          {t("backHome")}
        </Link>
      )}
    </div>
  );
}
