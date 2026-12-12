import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import { fmtDateTime } from "@/lib/dates";
import { latin } from "@/pages/review/reviewModel";
import { personNames } from "@/data/lists";
import { limitChanges, setOutdatedDays, type ControlMeter, type LimitChange } from "@/data/control";
import { daysKey, outdatedWith } from "./metersModel";

type Props = { days: number; rows: ControlMeter[]; canAct: boolean; onClose: () => void; onSaved: (days: number) => void };

// When is a meter "outdated"? One number for the whole company (phase 24), with every change kept.
export function LimitDialog({ days, rows, canAct, onClose, onSaved }: Props) {
  const { t } = useLanguage();
  const [val, setVal] = useState(String(days));
  const [log, setLog] = useState<LimitChange[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const dText = (n: number) => { const [k, v] = daysKey(n); return t(k).replace("{n}", v); };

  useEffect(() => {
    let live = true;
    limitChanges().then(async (l) => {
      if (!live) return;
      setLog(l);
      const n = await personNames(l.map((x) => x.changed_by));
      if (live) setNames(n);
    }, () => live && setLog([]));
    return () => { live = false; };
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [busy, onClose]);

  const n = Number(latin(val).trim());
  const ok = Number.isInteger(n) && n >= 1 && n <= 60;
  const go = async () => {
    if (busy) return;
    if (!ok) return setErr(t("mtLimNeed"));
    if (n === days) return onClose();
    setBusy(true); setErr(null);
    try { onSaved(await setOutdatedDays(n)); }
    catch (e) {
      const s = e instanceof Error ? e.message : "";
      setErr(/fetch|network/i.test(s) ? t("hxNetwork") : t("hxMakeFailed").replace("{m}", s)); setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[rgba(5,30,57,.45)] p-3" role="dialog" aria-modal="true" aria-label={t("mtLimT")}
      onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="flex max-h-[92vh] w-full max-w-[460px] flex-col overflow-hidden rounded-[20px] bg-paper shadow-float">
        <div className="flex items-center gap-3 border-b border-line px-5 py-4">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gold-50 text-[#8a5f13]"><Icon name="clock" className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1"><b className="block text-[17px]">{t("mtLimT")}</b><small className="text-[12.5px] text-muted">{t(canAct ? "mtLimS" : "mtLimReadOnly")}</small></span>
          <button type="button" onClick={onClose} disabled={busy} aria-label={t("ifClose")} className="grid h-8 w-8 place-items-center rounded-full bg-paper-3"><Icon name="x" className="h-4 w-4" /></button>
        </div>
        <div className="overflow-y-auto px-5 py-4">
          <label htmlFor="mt-lim" className="text-[12px] font-semibold text-muted">{t("mtLimL")}</label>
          <div className="mt-1.5 flex items-center gap-3">
            <input id="mt-lim" value={val} onChange={(e) => { setVal(e.target.value); setErr(null); }} inputMode="numeric" maxLength={2} disabled={!canAct}
              onKeyDown={(e) => { if (e.key === "Enter") void go(); }}
              className="h-12 w-20 rounded-ctl border border-line bg-paper text-center text-[18px] font-bold tabular-nums outline-none focus:border-navy-600 disabled:bg-paper-2" />
            <span className="text-[13.5px]">{t("mtLimUnit")}</span>
          </div>
          <p className="mb-0 mt-3 text-[12.5px] text-muted">{t("mtLimTip")}</p>
          {ok && <p className="mb-0 mt-2 text-[13px] font-semibold">{t("mtLimNow").replace("{n}", outdatedWith(rows, n).toLocaleString("en"))}</p>}
          <div className="mt-3 border-t border-line pt-2.5 text-[12px] leading-relaxed text-muted">
            {!log ? t("loading") : !log.length ? t("mtLimNever") : log.map((c) => (
              <div key={c.id}>{t("mtLimLog").replace("{p}", names[c.changed_by] ?? "—").replace("{a}", c.old_value === null ? "—" : dText(c.old_value))
                .replace("{b}", dText(c.new_value)).replace("{d}", fmtDateTime(c.changed_at))}</div>
            ))}
          </div>
        </div>
        {canAct && (
          <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3">
            {err && <p className="m-0 w-full text-[12.5px] text-bad" role="alert">{err}</p>}
            <button type="button" onClick={() => void go()} disabled={busy}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-ctl bg-gold px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50 md:flex-none">
              <Icon name="check" className="h-[18px] w-[18px]" />{t("mtLimSave")}
            </button>
            <button type="button" onClick={onClose} disabled={busy} className="rounded-ctl border border-line px-4 py-2.5 text-sm">{t("cancel")}</button>
          </div>
        )}
      </div>
    </div>
  );
}
