import { ROLE_KEYS, ROLES, type Role } from "@/app/roles";
import { useSession } from "@/app/session";
import { useLanguage } from "@/i18n/LanguageContext";

// Phase 1 only: lets Dara and the client see every role's menu before sign-in exists. Removed in phase 2.
export function PreviewBar({ onChange }: { onChange: (r: Role) => void }) {
  const { lang, t } = useLanguage();
  const { role } = useSession();
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-gold/30 bg-gold-50 px-4 py-2 text-[13px] text-gold-700">
      <b className="rounded-full bg-gold-100 px-2.5 py-0.5 font-semibold">{t("previewTitle")}</b>
      <span>{t("previewText")}</span>
      <label className="sr-only" htmlFor="preview-role">{t("previewTitle")}</label>
      <select id="preview-role" value={role} onChange={(e) => onChange(e.target.value as Role)}
        className="rounded-full border border-gold/40 bg-paper px-3 py-1 text-[13px] text-ink">
        {ROLE_KEYS.map((r) => <option key={r} value={r}>{ROLES[r][lang]}</option>)}
      </select>
    </div>
  );
}
