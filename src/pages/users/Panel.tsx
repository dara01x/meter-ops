import { useEffect, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";

// The side panel (computer) / tall bottom sheet (phone) used on the Users page for adding a person or a team.
export function Panel({ title, onClose, children, foot }: { title: string; onClose: () => void; children: ReactNode; foot: ReactNode }) {
  const { t } = useLanguage();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-navy-900/35" onClick={onClose} />
      <div className="absolute inset-x-0 bottom-0 flex max-h-[92%] flex-col rounded-t-[26px] bg-paper shadow-[0_-10px_30px_rgba(3,20,42,.2)] md:inset-y-0 md:bottom-auto md:start-auto md:end-0 md:h-full md:max-h-none md:w-[420px] md:rounded-none md:shadow-[0_0_40px_-12px_rgba(3,20,42,.45)]">
        <div className="mx-auto mb-1 mt-2 h-1 w-10 flex-none rounded bg-line md:hidden" />
        <div className="flex flex-none items-center gap-3 border-b border-line px-4 pb-3 pt-1 md:px-5 md:py-[18px]">
          <b className="flex-1 truncate text-[17px]">{title}</b>
          <button onClick={onClose} aria-label={t("cancel")} className="grid h-[34px] w-[34px] place-items-center rounded-[10px] border border-line bg-paper">
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-auto px-4 py-3.5 md:px-5 md:py-4">{children}</div>
        <div className="flex flex-none gap-2.5 border-t border-line bg-paper px-4 pb-4 pt-3 shadow-[0_-8px_18px_-14px_rgba(3,20,42,.4)] md:px-5 md:pb-3.5">{foot}</div>
      </div>
    </div>
  );
}

export const inputCls = "w-full rounded-ctl border border-line bg-paper px-3 py-2.5 text-sm outline-none focus:border-navy-600";
export const primaryBtn = "transition-soft flex-1 rounded-ctl bg-navy py-3 text-sm font-semibold text-white hover:bg-navy-700 disabled:opacity-60";
export const ghostBtn = "flex-1 rounded-ctl border border-line bg-paper py-3 text-sm font-semibold";

export function FieldBox({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[12.5px] font-semibold text-muted">{label}</span>
      {children}
    </label>
  );
}
