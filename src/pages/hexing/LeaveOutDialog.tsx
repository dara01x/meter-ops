import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import { leaveOut, type ReadyMeter } from "@/data/hexing";

type Props = { meters: ReadyMeter[]; onDone: (n: number) => void; onStale: () => void; onClose: () => void };

// Leave the ticked meters out of HEXING (client edit 2026-12-20): a reason is required; they can be brought back
// from the "Left out" tab. The server takes only meters that are in Ready now.
export function LeaveOutDialog({ meters, onDone, onStale, onClose }: Props) {
  const { t, lang } = useLanguage();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const many = meters.length > 10;

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [busy, onClose]);

  const go = async () => {
    if (busy) return;
    if (reason.trim().replace(/\s+/g, " ").length < 3) return setErr(t("hxLeaveNeedReason"));
    setBusy(true); setErr(null);
    try { onDone(await leaveOut(meters.map((m) => m.id), reason)); }
    catch (e) {
      const m = e instanceof Error ? e.message : "";
      if (/no longer ready/i.test(m)) return onStale();
      setErr(/fetch|network/i.test(m) ? t("hxNetwork") : t("hxLeaveFailed").replace("{m}", m));
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[rgba(5,30,57,.45)] p-3" role="dialog" aria-modal="true" aria-label={t("hxLeaveT")}
      onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="flex max-h-[92vh] w-full max-w-[480px] flex-col overflow-hidden rounded-[20px] bg-paper shadow-float">
        <div className="flex items-center gap-3 border-b border-line px-5 py-4">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-paper-3 text-muted"><Icon name="x" className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1"><b className="block text-[17px]">{t("hxLeaveT")}</b>
            <small className="text-[12.5px] text-muted">{t("hxMetersN").replace("{n}", String(meters.length))}</small></span>
          <button type="button" onClick={onClose} disabled={busy} aria-label={t("ifClose")} className="grid h-8 w-8 place-items-center rounded-full bg-paper-3"><Icon name="x" className="h-4 w-4" /></button>
        </div>
        <div className="flex flex-col gap-2.5 overflow-y-auto px-5 py-4">
          {many ? (
            <div className="flex gap-2.5 rounded-xl bg-[#fdf6ea] p-2.5 text-[13px] font-semibold text-[#8a5f13]"><Icon name="alert" className="mt-0.5 h-4 w-4 flex-none" />{t("hxLeaveMany").replace("{n}", String(meters.length))}</div>
          ) : (
            <div className="flex flex-wrap gap-1">{meters.map((m) => <span key={m.id} className="rounded-md border border-line bg-paper-2 px-2 py-0.5 text-[12px]"><bdi>{m.task_id}</bdi> · <bdi dir="ltr">{m.new_serial}</bdi></span>)}</div>
          )}
          <p className="m-0 text-[12.5px] text-muted">{t("hxLeaveNote")}</p>
          <textarea value={reason} onChange={(e) => { setReason(e.target.value); setErr(null); }} rows={2} maxLength={300} autoFocus
            aria-label={t("hxLeaveReason")} placeholder={t("hxLeaveReason")} dir={lang === "ar" ? "rtl" : "ltr"}
            className="w-full rounded-ctl border border-line bg-paper px-3 py-2 text-[14px] outline-none focus:border-navy-600" />
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3">
          {err && <p className="m-0 w-full text-[12.5px] text-bad" role="alert">{err}</p>}
          <button type="button" onClick={() => void go()} disabled={busy}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-ctl bg-bad px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50 md:flex-none">
            {t("hxLeaveGo")}
          </button>
          <button type="button" onClick={onClose} disabled={busy} className="rounded-ctl border border-line px-4 py-2.5 text-sm">{t("cancel")}</button>
        </div>
      </div>
    </div>
  );
}
