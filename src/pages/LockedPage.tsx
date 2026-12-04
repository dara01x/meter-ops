import { Link } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { HUES } from "@/app/hues";
import type { PageKey } from "@/app/pages";
import { ROLES, rolesWithPage } from "@/app/roles";
import { usePerson } from "@/app/session";
import { useLanguage } from "@/i18n/LanguageContext";
import { usePageText } from "@/components/layout/usePage";

// Shown when a person opens a page that belongs to another role (by typing or keeping an old link).
export function LockedPage({ page }: { page: PageKey }) {
  const { lang, t } = useLanguage();
  const { role } = usePerson();
  const { title } = usePageText()(page);
  const owners = rolesWithPage(page).map((r) => ROLES[r][lang]).join(lang === "ar" ? "، " : ", ");
  return (
    <div role="alert" className="mx-auto mt-6 flex max-w-[520px] flex-col items-center rounded-hero border border-line bg-paper px-7 py-8 text-center shadow-soft md:mt-8">
      <span className="mb-3.5 grid h-[72px] w-[72px] place-items-center rounded-[22px]" style={{ background: HUES.coral.tint, color: HUES.coral.color }}>
        <Icon name="lock" className="h-8 w-8" />
      </span>
      <h2 className="m-0 mb-1.5 text-[19px] font-bold">{t("lockTitle")}</h2>
      <p className="m-0 mb-4 text-muted">{t("lockText").replace("{page}", title).replace("{roles}", owners)}</p>
      <Link to={`/${ROLES[role].menu[0]}`} className="transition-soft inline-flex items-center gap-2 rounded-ctl bg-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy-700">
        {t("backHome")}
      </Link>
    </div>
  );
}
