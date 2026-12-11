import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { ISSUE_REASONS, openIssue, type ControlMeter, type IssueReason } from "@/data/control";

// Record a technical issue: a reason from the fixed list and an optional note ("other" needs one).
export function IssueDialog({ meter, onClose, onDone }: { meter: ControlMeter; onClose: () => void; onDone: () => void }) {
  const { t } = useLanguage();
  const [reason, setReason] = useState<IssueReason | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [client] = useState(() => crypto.randomUUID()); // a double click or a retry records one issue

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [busy, onClose]);

  const go = async () => {
    if (busy) return;
    if (!reason) return setErr(t("mtIssuePick"));
    if (reason === "other" && !note.trim()) return setErr(t("mtIssueNeedOther"));
    setBusy(true); setErr(null);
    try { await openIssue(meter.id, reason, note, client); onDone(); }
    catch (e) {
      const s = e instanceof Error ? e.message : "";
      setErr(/fetch|network/i.test(s) ? t("hxNetwork") : t("hxMakeFailed").replace("{m}", s)); setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[rgba(5,30,57,.45)] p-3" role="dialog" aria-modal="true" aria-label={t("mtOpenIssue")}
      onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="flex max-h-[92vh] w-full max-w-[480px] flex-col overflow-hidden rounded-[20px] bg-paper shadow-float">
        <div className="flex items-center gap-3 border-b border-line px-5 py-4">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#fbe9e3] text-bad"><Icon name="alert" className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1"><b className="block text-[17px]">{t("mtOpenIssue")}</b>
            <small className="text-[12.5px] text-muted"><bdi>{meter.task_id}</bdi> · <bdi dir="ltr">{meter.new_serial}</bdi></small></span>
          <button type="button" onClick={onClose} disabled={busy} aria-label={t("ifClose")} className="grid h-8 w-8 place-items-center rounded-full bg-paper-3"><Icon name="x" className="h-4 w-4" /></button>
        </div>
        <div className="flex flex-col gap-1.5 overflow-y-auto px-5 py-4" role="radiogroup" aria-label={t("mtIssueWhy")}>
          <div className="text-[12px] font-semibold text-muted">{t("mtIssueWhy")}</div>
          {ISSUE_REASONS.map((r) => (
            <button key={r} type="button" role="radio" aria-checked={reason === r} onClick={() => { setReason(r); setErr(null); }}
              className={`flex items-center gap-2.5 rounded-xl border-[1.5px] px-3 py-2 text-start text-[13.5px] ${reason === r ? "border-bad bg-[#fbe9e3] font-semibold text-bad" : "border-line bg-paper"}`}>
              <span className={`h-4 w-4 flex-none rounded-full ${reason === r ? "border-[5px] border-bad" : "border-2 border-line-2"}`} />{t(`mtR_${r}` as StringKey)}
            </button>
          ))}
          <div className="mt-2 text-[12px] font-semibold text-muted">{t("mtMarkNote")}</div>
          <textarea value={note} onChange={(e) => { setNote(e.target.value); setErr(null); }} rows={2} maxLength={300} aria-label={t("mtMarkNote")}
            className="w-full rounded-ctl border border-line bg-paper px-3 py-2 text-[14px] outline-none focus:border-navy-600" />
          <p className="m-0 text-[12.5px] text-muted">{t("mtIssueTip")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3">
          {err && <p className="m-0 w-full text-[12.5px] text-bad" role="alert">{err}</p>}
          <button type="button" onClick={() => void go()} disabled={busy}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-ctl bg-bad px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50 md:flex-none">
            <Icon name="alert" className="h-[18px] w-[18px]" />{t("mtIssueGo")}
          </button>
          <button type="button" onClick={onClose} disabled={busy} className="rounded-ctl border border-line px-4 py-2.5 text-sm">{t("cancel")}</button>
        </div>
      </div>
    </div>
  );
}
