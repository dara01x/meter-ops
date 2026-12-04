import type { PageKey } from "@/app/pages";
import { ROLES } from "@/app/roles";
import { usePerson } from "@/app/session";
import { useLanguage } from "@/i18n/LanguageContext";
import { iraqDate } from "@/lib/dates";
import { firstName, greetingKey } from "@/components/layout/greeting";
import { PageCard } from "./PageCard";
import { PlaceholderPage } from "./PlaceholderPage";
import { Journey, YourPart } from "./RoleIntro";

// The first page of each role. Computer: welcome band, the meter's journey (the role's steps in gold), the role's part, its sections.
// Phone: the header greets; the role's part and the sections below.
export function HomePage({ page }: { page: PageKey }) {
  const { lang, t } = useLanguage();
  const { role, name } = usePerson();
  const r = ROLES[role];
  const who = firstName(name);
  const cards = r.menu.filter((k) => k !== page);
  const comma = lang === "ar" ? "، " : ", ";

  return (
    <div>
      <section className="relative mb-[22px] hidden overflow-hidden rounded-hero bg-gradient-to-br from-navy via-navy-600 to-navy-400 px-6 py-[22px] text-white md:block">
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] bg-gradient-to-r from-transparent via-gold to-transparent" />
        <img aria-hidden src="/brand/logo-mark-light.svg" alt="" className="pointer-events-none absolute -top-6 w-[170px] opacity-[.09] [inset-inline-end:-10px]" />
        <h2 className="m-0 text-[22px] font-bold leading-snug">{t(greetingKey())}{comma}{who}</h2>
        <p className="mb-3.5 mt-1 text-[13.5px] text-[#c9d6e4]">{iraqDate(lang)}</p>
        <div className="flex flex-wrap gap-2 text-[12.5px]">
          <span className="rounded-full border border-gold/40 bg-gold/[.18] px-3 py-1 text-[#f3d9a8]">{r[lang]}</span>
          <span className="rounded-full border border-white/[.14] bg-white/10 px-3 py-1">{cards.length} {t("sectionsOpen")}</span>
        </div>
      </section>
      <Journey role={role} />
      <YourPart role={role} />
      {page === "home" ? (
        <>
          <div className="mb-3 flex items-baseline justify-between">
            <b className="text-base">{t("yourSections")}</b>
            <span className="hidden text-[12.5px] text-muted md:inline">{t("pickSection")}</span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-[repeat(auto-fill,minmax(220px,1fr))] md:gap-3.5">
            {cards.map((k) => <PageCard key={k} page={k} />)}
          </div>
        </>
      ) : (
        <PlaceholderPage page={page} showBack={false} />
      )}
    </div>
  );
}
