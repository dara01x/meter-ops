import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { ISSUE_REASONS, type ControlMeter, type IssueReason } from "@/data/control";
import { openTicket, ticketEngineers, type Priority, type Ticket, type TicketEngineer } from "@/data/tickets";

// Open a technical ticket from a meter (phase 25): the meter's open issue (or a reason, recorded with the ticket),
// the priority, what is needed, and an engineer now or later. One open ticket per meter (the database checks).
export function OpenTicketDialog({ meter, onClose, onDone }: { meter: ControlMeter; onClose: () => void; onDone: (t: Ticket) => void }) {
  const { t } = useLanguage();
  const [reason, setReason] = useState<IssueReason | "">("");
  const [priority, setPriority] = useState<Priority>("normal");
  const [need, setNeed] = useState("");
  const [engs, setEngs] = useState<TicketEngineer[] | null>(null);
  const [eng, setEng] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [client] = useState(() => crypto.randomUUID()); // a double click or a retry opens one ticket

  useEffect(() => { ticketEngineers().then(setEngs, () => setEngs([])); }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [busy, onClose]);

  const hasIssue = !!meter.issue_id;
  const go = async () => {
    if (busy) return;
    if (!hasIssue && !reason) return setErr(t("tcDlgPick"));
    if (!hasIssue && reason === "other" && !need.trim()) return setErr(t("tcNeedOther"));
    setBusy(true); setErr(null);
    try { onDone(await openTicket(meter.id, hasIssue ? null : (reason as IssueReason), priority, need, eng || null, client)); }
    catch (e) {
      const s = e instanceof Error ? e.message : "";
      setErr(/fetch|network/i.test(s) ? t("hxNetwork") : t("hxMakeFailed").replace("{m}", s)); setBusy(false);
    }
  };

  const label = "mb-1 mt-3 block text-[12px] font-semibold text-muted first:mt-0";
  const field = "h-11 w-full rounded-ctl border border-line bg-paper px-3 text-[14px] outline-none focus:border-navy-600";
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[rgba(5,30,57,.45)] p-3" role="dialog" aria-modal="true" aria-label={t("tcDlgT")}
      onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="flex max-h-[92vh] w-full max-w-[520px] flex-col overflow-hidden rounded-[20px] bg-paper shadow-float">
        <div className="flex items-center gap-3 border-b border-line px-5 py-4">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#fbf1de] text-[#8a5f13]"><Icon name="tickets" className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1"><b className="block text-[17px]">{t("tcDlgT")}</b>
            <small className="text-[12.5px] text-muted"><bdi>{meter.task_id}</bdi> · <bdi dir="ltr">{meter.new_serial}</bdi></small></span>
          <button type="button" onClick={onClose} disabled={busy} aria-label={t("ifClose")} className="grid h-8 w-8 place-items-center rounded-full bg-paper-3"><Icon name="x" className="h-4 w-4" /></button>
        </div>
        <div className="overflow-y-auto px-5 py-4">
          <label className={label} htmlFor="tc-why">{t("tcDlgIssue")}</label>
          {hasIssue ? (
            <div id="tc-why" className="rounded-ctl border border-line bg-paper-2 px-3 py-2.5 text-[14px]">
              {t("tcDlgIssueOpen").replace("{r}", t(`mtR_${meter.issue_reason}` as StringKey))}
              {meter.issue_note && <small className="block text-[12px] text-muted"><bdi dir="auto">{meter.issue_note}</bdi></small>}
            </div>
          ) : (
            <select id="tc-why" value={reason} onChange={(e) => { setReason(e.target.value as IssueReason); setErr(null); }} className={field}>
              <option value="">{t("tcDlgPick")}</option>
              {ISSUE_REASONS.map((r) => <option key={r} value={r}>{t(`mtR_${r}` as StringKey)}</option>)}
            </select>
          )}
          <span className={label}>{t("tcDlgPri")}</span>
          <span className="inline-flex overflow-hidden rounded-ctl border border-line" role="radiogroup" aria-label={t("tcDlgPri")}>
            {(["normal", "urgent"] as Priority[]).map((p) => (
              <button key={p} type="button" role="radio" aria-checked={priority === p} onClick={() => setPriority(p)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-[13.5px] font-semibold ${priority === p ? (p === "urgent" ? "bg-[#fbe9e3] text-bad" : "bg-navy text-white") : "bg-paper text-muted"}`}>
                {p === "urgent" && <Icon name="alert" className="h-4 w-4" />}{t(`tcPr_${p}`)}
              </button>
            ))}
          </span>
          <label className={label} htmlFor="tc-need">{t("tcDlgNeed")}</label>
          <textarea id="tc-need" value={need} onChange={(e) => { setNeed(e.target.value); setErr(null); }} rows={3} maxLength={500}
            className="w-full rounded-ctl border border-line bg-paper px-3 py-2 text-[14px] outline-none focus:border-navy-600" />
          <label className={label} htmlFor="tc-eng">{t("tcDlgEng")}</label>
          <select id="tc-eng" value={eng} onChange={(e) => setEng(e.target.value)} disabled={!engs} className={field}>
            <option value="">{t("tcDlgEngNone")}</option>
            {(engs ?? []).map((x) => <option key={x.id} value={x.id}>{t("tcDlgEngOpt").replace("{n}", x.full_name).replace("{c}", String(x.open_count))}</option>)}
          </select>
          {engs && !engs.length && <p className="m-0 mt-1 text-[12px] text-warn">{t("tcNoEngs")}</p>}
          <p className="m-0 mt-3 text-[12.5px] text-muted">{t("tcDlgTip")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3">
          {err && <p className="m-0 w-full text-[12.5px] text-bad" role="alert">{err}</p>}
          <button type="button" onClick={() => void go()} disabled={busy}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-ctl bg-gold px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50 md:flex-none">
            <Icon name="tickets" className="h-[18px] w-[18px]" />{t("tcDlgGo")}
          </button>
          <button type="button" onClick={onClose} disabled={busy} className="rounded-ctl border border-line px-4 py-2.5 text-sm">{t("cancel")}</button>
        </div>
      </div>
    </div>
  );
}
