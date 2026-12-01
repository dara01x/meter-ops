import { useState, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";

// A labelled field in a rounded box (soft grey on a phone, bordered on a computer). The box shows focus; the input draws no outline.
export function Field(props: {
  id: string; label: string; icon: IconName; error?: boolean; hint?: string;
  children?: ReactNode; type?: string; value?: string; onChange?: (v: string) => void; autoComplete?: string; ltr?: boolean;
}) {
  const { t } = useLanguage();
  const [show, setShow] = useState(false);
  const isPass = props.type === "password";
  const box = `flex items-center rounded-ctl border transition-soft focus-within:border-navy-600 focus-within:shadow-[0_0_0_3px_rgba(22,69,111,.14)] ${
    props.error ? "border-bad bg-paper shadow-[0_0_0_3px_rgba(179,38,30,.1)]" : "border-transparent bg-paper-2 md:border-line md:bg-paper"
  }`;
  return (
    <div className="mb-3.5">
      <label htmlFor={props.id} className="mb-1.5 block text-[13.5px] font-semibold">{props.label}</label>
      <div className={box}>
        <span className="ms-3 text-muted"><Icon name={props.icon} /></span>
        {props.children ?? (
          <input id={props.id} type={isPass && show ? "text" : props.type ?? "text"} value={props.value}
            onChange={(e) => props.onChange?.(e.target.value)} autoComplete={props.autoComplete} dir={props.ltr ? "ltr" : undefined}
            aria-invalid={props.error || undefined}
            className="min-w-0 flex-1 bg-transparent px-3 py-[11px] text-[14.5px] outline-none focus:outline-none focus-visible:outline-none" />
        )}
        {isPass && (
          <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? t("hidePassword") : t("showPassword")}
            className="grid place-items-center px-3 text-muted outline-none focus-visible:text-navy">
            <Icon name={show ? "eyeOff" : "eye"} />
          </button>
        )}
      </div>
      {props.hint && <div className="mt-1 text-xs text-muted">{props.hint}</div>}
    </div>
  );
}
