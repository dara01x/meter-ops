import { HUES, ROLE_HUE } from "@/app/hues";
import { ROLES, type Role } from "@/app/roles";
import { useLanguage } from "@/i18n/LanguageContext";

export function RoleChip({ role }: { role: Role }) {
  const { lang } = useLanguage();
  const h = HUES[ROLE_HUE[role]];
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-[3px] text-[12.5px] font-semibold" style={{ background: h.tint, color: h.color }}>
      <i className="h-[7px] w-[7px] rounded-full bg-current" />{ROLES[role][lang]}
    </span>
  );
}

export function StatusPill({ active }: { active: boolean }) {
  const { t } = useLanguage();
  return (
    <span className={`whitespace-nowrap rounded-full px-2.5 py-[3px] text-xs font-semibold ${active ? "bg-[#e5f3ea] text-[#2c8650]" : "bg-[#fbe9e3] text-[#a4402c]"}`}>
      {active ? t("active") : t("switchedOff")}
    </span>
  );
}
