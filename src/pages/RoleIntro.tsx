import { Icon } from "@/components/ui/Icon";
import { JOURNEY, ROLES, type Role } from "@/app/roles";
import { useLanguage } from "@/i18n/LanguageContext";

/** The meter's journey in six steps; the role's own steps in gold. Computer only. */
export function Journey({ role }: { role: Role }) {
  const { lang, t } = useLanguage();
  const mine = ROLES[role].steps;
  return (
    <section className="mb-[22px] hidden rounded-card border border-line bg-paper px-[18px] py-4 shadow-soft md:block">
      <div className="mb-3 flex items-baseline justify-between">
        <b className="text-[15px]">{t("journey")}</b>
        <span className="text-[12.5px] text-muted">{t("journeySub")}</span>
      </div>
      <ol className="m-0 grid list-none grid-cols-6 gap-2 p-0">
        {JOURNEY.map((s, i) => {
          const on = mine.includes(i + 1);
          return (
            <li key={i} className={`min-w-0 rounded-tile border p-2.5 ${on ? "border-[#ecd3a5] bg-gold-50" : "border-line bg-paper-2"}`}>
              <span className={`grid h-6 w-6 place-items-center rounded-full border text-xs font-bold ${on ? "border-gold bg-gold text-navy" : "border-line bg-paper text-muted"}`}>{i + 1}</span>
              <b className="mt-2 block text-[13px] leading-snug">{s[lang]}</b>
              <small className={`mt-0.5 block text-[11.5px] ${on ? "font-semibold text-gold-700" : "text-muted"}`}>{ROLES[s.role][lang]}</small>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** One sentence on what this role does. */
export function YourPart({ role }: { role: Role }) {
  const { lang, t } = useLanguage();
  const r = ROLES[role];
  return (
    <section className="mb-[22px] flex items-start gap-3.5 rounded-card border border-line bg-paper px-[18px] py-4 shadow-soft">
      <span className="grid h-[46px] w-[46px] flex-none place-items-center rounded-tile border border-[#ecd3a5] bg-gold-50 text-gold-700">
        <Icon name="star" className="h-[22px] w-[22px]" />
      </span>
      <div>
        <b className="mb-0.5 block text-[15px]">{t("yourPart")}: {r[lang]}</b>
        <p className="m-0 text-[13.5px] text-muted">{r.part[lang]}</p>
      </div>
    </section>
  );
}
