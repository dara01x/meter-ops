import { useLanguage } from "@/i18n/LanguageContext";
import type { PaidPlace } from "@/data/payments";

/** Where an encroachment payment was paid (client edit 2026-12-26): one tap, always needed. */
export function PlaceChoice({ label, value, onChange }: { label: string; value: PaidPlace | ""; onChange: (v: PaidPlace) => void }) {
  const { t } = useLanguage();
  return (
    <div>
      <span className="mb-1 block text-[12.5px] text-muted">{label} <span className="text-bad">*</span></span>
      <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label={label}>
        {(["home", "company"] as const).map((v) => (
          <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}
            className={`min-h-[44px] rounded-ctl border-[1.5px] px-2 py-2.5 text-[13.5px] font-semibold ${value === v ? "border-navy bg-navy text-white" : "border-line bg-paper"}`}>{t(v === "home" ? "pyAtHome" : "pyAtCompany")}</button>
        ))}
      </div>
    </div>
  );
}
