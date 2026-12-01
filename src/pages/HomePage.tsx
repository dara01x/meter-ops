import { Link } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { PAGES, type PageKey } from "@/app/pages";
import { ROLES } from "@/app/roles";
import { useSession } from "@/app/session";
import { useLanguage } from "@/i18n/LanguageContext";
import { usePageText } from "@/components/layout/usePage";
import { iraqDate } from "@/lib/dates";
import { PhaseTag } from "./PhaseTag";
import { PlaceholderPage } from "./PlaceholderPage";

// The first page of each role: a greeting, today's date (Iraq time) and a card per menu item.
export function HomePage({ page }: { page: PageKey }) {
  const { lang, t } = useLanguage();
  const { role, name } = useSession();
  const text = usePageText();
  const who = name ?? t("previewUser");
  const cards = ROLES[role].menu.filter((k) => k !== page);

  return (
    <div>
      <p className="m-0 text-xl font-semibold">{t("hello")}{lang === "ar" ? "، " : ", "}{who}</p>
      <p className="mb-5 mt-0.5 text-[13.5px] text-muted">{iraqDate(lang)}</p>
      {page === "home" ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(210px,1fr))]">
          {cards.map((k) => (
            <Link key={k} to={`/${k}`} className="transition-soft flex flex-col gap-1.5 rounded border border-line bg-paper p-3.5 hover:border-navy-500">
              <span className="flex items-center gap-2 text-[14.5px] font-semibold">
                <span className="text-navy-500"><Icon name={PAGES[k].icon} /></span>
                {text(k).title}
              </span>
              <span className="text-[13px] text-muted">{text(k).about}</span>
              <PhaseTag phase={PAGES[k].phase} />
            </Link>
          ))}
        </div>
      ) : (
        <PlaceholderPage page={page} />
      )}
    </div>
  );
}
