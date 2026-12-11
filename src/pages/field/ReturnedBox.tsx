import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import { listMyReturned, type ReviewRow } from "@/data/review";
import type { OutItem } from "@/data/outbox";
import { FixReturned, REASON_KEY } from "./FixReturned";
import { Toast } from "@/pages/users/Toast";

// "Returned to you" (phase 20): the red box at the top of Today with the records the office sent back, why, and a button
// to fix and send them again. A fix waiting in the outbox shows as "waiting" instead of a button.
export function ReturnedBox({ userId, tick, items }: { userId: string; tick: number; items: OutItem[] }) {
  const { lang, t } = useLanguage();
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [fixing, setFixing] = useState<ReviewRow | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const load = useCallback(async () => { try { setRows(await listMyReturned(userId)); } catch { /* offline: keep the last list */ } }, [userId]);
  useEffect(() => {
    void load();
    const id = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 60_000);
    window.addEventListener("online", load); window.addEventListener("focus", load);
    return () => { clearInterval(id); window.removeEventListener("online", load); window.removeEventListener("focus", load); };
  }, [load, tick]);

  const waiting = (r: ReviewRow) => items.some((i) => i.kind === "fix" && i.state === "wait" && i.fixed?.installationId === r.id);
  if (!rows.length && !toast) return null;
  const sep = lang === "ar" ? "، " : ", ";
  return (
    <>
      {rows.length > 0 && (
        <section className="mb-3 rounded-tile border-[1.5px] border-[#f1c4bf] bg-paper p-3 shadow-card" aria-label={t("rvBox1")}>
          <div className="mb-1 flex items-center gap-2.5">
            <span className="relative grid h-9 w-9 flex-none place-items-center rounded-[11px] bg-[#fbe9e7] text-bad">
              <Icon name="alert" className="h-[18px] w-[18px]" />
              <i className="absolute -end-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-bad px-1 text-[10.5px] font-bold not-italic text-white">{rows.length}</i>
            </span>
            <span className="min-w-0 flex-1"><b className="block text-[14.5px]">{rows.length === 1 ? t("rvBox1") : t("rvBoxN").replace("{n}", String(rows.length))}</b><small className="text-[11.5px] text-muted">{t("rvBoxSub")}</small></span>
          </div>
          {rows.map((r) => (
            <div key={r.id} className="flex items-center gap-2.5 border-t border-line py-2.5">
              <span className="min-w-0 flex-1">
                <b className="block truncate text-[13.5px]"><bdi>{r.task_id}</bdi> · <bdi>{r.customer_name || r.customer_account}</bdi></b>
                <small className="block text-[11.5px] text-bad">{(r.return_reasons ?? []).map((x) => t(REASON_KEY[x])).join(sep)}{r.review_note ? ` · ${r.review_note}` : ""}</small>
              </span>
              {waiting(r) ? <span className="whitespace-nowrap rounded-full bg-gold-100 px-2.5 py-1 text-[11.5px] font-semibold text-gold-700">{t("obStWait")}</span>
                : <button onClick={() => setFixing(r)} className="whitespace-nowrap rounded-full bg-gold-100 px-3.5 py-1.5 text-[12.5px] font-bold text-navy">{t("rvFixBtn")}</button>}
            </div>
          ))}
        </section>
      )}
      {fixing && <FixReturned row={fixing} userId={userId} onClose={() => setFixing(null)} onSent={(queued) => { setFixing(null); setToast(t(queued ? "rvFixSaved" : "rvFixDone").replace("{c}", fixing.task_id)); void load(); }} />}
      <Toast text={toast} onDone={() => setToast(null)} />
    </>
  );
}
