import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { deleteInstallation, type DeleteError } from "@/data/review";
import type { ReadyMeter } from "@/data/hexing";
import { DeleteWarnings } from "@/pages/review/DeleteWarnings";

type Props = { meters: ReadyMeter[]; onDone: (n: number) => void; onSome: (n: number) => void; onClose: () => void };

// Client edit 2026-12-20 (Dara: "a straight delete button" → "Erase the record everywhere"): the ticked meters are erased
// from the whole system, one by one, with the same database function as the office's delete (one log line each).
const LOG_REASON = "حُذف من صفحة هيكسنغ (HEXING page)";
const WHY: Record<DeleteError, StringKey> = { hexing: "rvDelHexing", ticket: "rvDelTicket", stock: "rvDelStock", reason: "rvDelNeedReason", failed: "hxLoadFailed" };

export function DeleteDialog({ meters: start, onDone, onSome, onClose }: Props) {
  const { t } = useLanguage();
  const [meters] = useState(start); // fixed for this dialog, even when the list behind it reloads
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [failed, setFailed] = useState<[string, DeleteError][] | null>(null);
  const many = meters.length > 10;

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [busy, onClose]);

  const go = async () => {
    if (busy) return;
    setBusy(true);
    const bad: [string, DeleteError][] = [];
    let n = 0;
    for (const m of meters) {
      const e = await deleteInstallation(m.id, LOG_REASON);
      if (e) bad.push([m.task_id, e]); else n++;
      setDone(n + bad.length);
    }
    setBusy(false);
    if (!bad.length) return onDone(n);
    setFailed(bad); onSome(n);
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[rgba(5,30,57,.45)] p-3" role="dialog" aria-modal="true" aria-label={t("hxDelT")}
      onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="flex max-h-[92vh] w-full max-w-[480px] flex-col overflow-hidden rounded-[20px] bg-paper shadow-float">
        <div className="flex items-center gap-3 border-b border-line px-5 py-4">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#fbe9e3] text-bad"><Icon name="trash" className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1"><b className="block text-[17px]">{t("hxDelT")}</b>
            <small className="text-[12.5px] text-muted">{t("hxMetersN").replace("{n}", String(meters.length))}</small></span>
          <button type="button" onClick={onClose} disabled={busy} aria-label={t("ifClose")} className="grid h-8 w-8 place-items-center rounded-full bg-paper-3"><Icon name="x" className="h-4 w-4" /></button>
        </div>
        <div className="flex flex-col gap-2.5 overflow-y-auto px-5 py-4">
          {failed ? (
            <>
              <p className="m-0 text-[13.5px] font-semibold">{t("hxDelSome").replace("{d}", String(meters.length - failed.length)).replace("{n}", String(meters.length))}</p>
              {failed.map(([c, e]) => <p key={c} className="m-0 text-[13px] text-bad"><bdi>{c}</bdi>: {t(WHY[e])}</p>)}
            </>
          ) : (
            <>
              {many ? (
                <div className="flex gap-2.5 rounded-xl bg-[#fdf6ea] p-2.5 text-[13px] font-semibold text-[#8a5f13]"><Icon name="alert" className="mt-0.5 h-4 w-4 flex-none" />{t("hxDelMany").replace("{n}", String(meters.length))}</div>
              ) : (
                <div className="flex flex-wrap gap-1">{meters.map((m) => <span key={m.id} className="rounded-md border border-line bg-paper-2 px-2 py-0.5 text-[12px]"><bdi>{m.task_id}</bdi> · <bdi dir="ltr">{m.new_serial}</bdi></span>)}</div>
              )}
              <p className="m-0 text-[13px] font-semibold text-bad">{t("hxDelNote")}</p>
              <DeleteWarnings ids={meters.map((m) => m.id)} />
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3">
          {failed ? (
            <button type="button" onClick={onClose} className="flex-1 rounded-ctl border border-line px-4 py-2.5 text-sm md:flex-none">{t("ifClose")}</button>
          ) : (
            <>
              <button type="button" onClick={() => void go()} disabled={busy}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-ctl bg-bad px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60 md:flex-none">
                <Icon name="trash" className="h-4 w-4" />{busy ? t("hxDeleting").replace("{d}", String(done)).replace("{n}", String(meters.length)) : t("hxDelGo")}
              </button>
              <button type="button" onClick={onClose} disabled={busy} className="rounded-ctl border border-line px-4 py-2.5 text-sm">{t("cancel")}</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
