import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import { fmtDateTime } from "@/lib/dates";
import { personNames } from "@/data/lists";
import { undoReport, type CommReport } from "@/data/control";

// The communication reports uploaded (latest 50), each can be undone with a reason. Nothing is deleted.
export function ReportsDialog({ reports, onClose, onUndone }: { reports: CommReport[]; onClose: () => void; onUndone: (r: CommReport) => void }) {
  const { t } = useLanguage();
  const [names, setNames] = useState<Record<string, string>>({});
  const [undoing, setUndoing] = useState<CommReport | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const ids = reports.flatMap((r) => [r.made_by, r.undone_by]).filter((x): x is string => !!x);
    if (ids.length) void personNames(ids).then(setNames);
  }, [reports]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [busy, onClose]);

  const by = (id: string | null) => (id && names[id]) || "—";
  const undo = async () => {
    if (!undoing || busy) return;
    if (!reason.trim()) return setErr(t("mtRepUndoNeed"));
    setBusy(true); setErr(null);
    try { const r = await undoReport(undoing.id, reason); setUndoing(null); setReason(""); setBusy(false); onUndone(r); }
    catch (e) { setErr(t("hxMakeFailed").replace("{m}", e instanceof Error ? e.message : "")); setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[rgba(5,30,57,.45)] p-3" role="dialog" aria-modal="true" aria-label={t("mtRepsT")}
      onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="flex max-h-[92vh] w-full max-w-[560px] flex-col overflow-hidden rounded-[20px] bg-paper shadow-float">
        <div className="flex items-center gap-3 border-b border-line px-5 py-4">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-paper-2 text-navy"><Icon name="file" className="h-5 w-5" /></span>
          <b className="min-w-0 flex-1 text-[17px]">{t("mtRepsT")}</b>
          <button type="button" onClick={onClose} disabled={busy} aria-label={t("ifClose")} className="grid h-8 w-8 place-items-center rounded-full bg-paper-3"><Icon name="x" className="h-4 w-4" /></button>
        </div>
        <div className="flex flex-col gap-2 overflow-y-auto px-5 py-4">
          {!reports.length && <p className="text-sm text-muted">{t("mtRepsEmpty")}</p>}
          {reports.map((x) => (
            <div key={x.id} className={`flex items-start gap-2.5 rounded-xl border border-line p-2.5 text-[12.5px] ${x.undone_at ? "bg-paper-2 text-muted" : ""}`}>
              <span className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-paper-2 text-muted"><Icon name="file" className="h-4 w-4" /></span>
              <span className="min-w-0 flex-1">
                <b className={`block truncate ${x.undone_at ? "line-through" : ""}`}><bdi dir="ltr">{x.file_name}</bdi></b>
                <small className="block text-muted">{t("mtRepBy").replace("{p}", by(x.made_by)).replace("{d}", fmtDateTime(x.made_at)).replace("{n}", String(x.row_count))}</small>
                <small className="block">{t("mtRepCounts").replace("{y}", String(x.communicating)).replace("{n}", String(x.not_communicating))}</small>
                {x.undone_at && <small className="block"><b>{t("mtRepUndone").replace("{p}", by(x.undone_by)).replace("{d}", fmtDateTime(x.undone_at))}</b> · <bdi>{x.undo_reason}</bdi></small>}
                {!x.undone_at && !undoing && (
                  <button type="button" onClick={() => { setUndoing(x); setReason(""); setErr(null); }} className="mt-1 inline-flex items-center gap-1 text-[12px] font-semibold text-bad">
                    <Icon name="undo" className="h-3.5 w-3.5" />{t("mtRepUndo")}
                  </button>
                )}
              </span>
            </div>
          ))}
        </div>
        {undoing && (
          <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3">
            <p className="m-0 w-full text-[12.5px] text-muted"><b className="text-ink"><bdi dir="ltr">{undoing.file_name}</bdi></b> · {t("mtRepUndoNote")}</p>
            <textarea value={reason} onChange={(e) => { setReason(e.target.value); setErr(null); }} rows={2} maxLength={300} autoFocus
              aria-label={t("mtRepUndoReason")} placeholder={t("mtRepUndoReason")} className="w-full rounded-ctl border border-line bg-paper px-3 py-2 text-[14px] outline-none focus:border-navy-600" />
            {err && <p className="m-0 w-full text-[12.5px] text-bad" role="alert">{err}</p>}
            <button type="button" disabled={busy} onClick={() => void undo()} className="inline-flex flex-1 items-center justify-center gap-2 rounded-ctl bg-bad px-4 py-2.5 text-sm font-semibold text-white">
              <Icon name="undo" className="h-[18px] w-[18px]" />{t("hxUndoGo")}
            </button>
            <button type="button" disabled={busy} onClick={() => { setUndoing(null); setErr(null); }} className="rounded-ctl border border-line px-4 py-2.5 text-sm">{t("cancel")}</button>
          </div>
        )}
      </div>
    </div>
  );
}
