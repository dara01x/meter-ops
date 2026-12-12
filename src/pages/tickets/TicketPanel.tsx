import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { fmtDateTime } from "@/lib/dates";
import { personNames } from "@/data/lists";
import { assignTicket, ticketEngineers, ticketHistory, TICKET_STATUSES, type Ticket, type TicketEngineer, type TicketEvent } from "@/data/tickets";
import { ago } from "@/pages/meters/metersModel";
import { ST_CLS, StatusChip } from "./ticketBits";

type Props = { ticket: Ticket; canAct: boolean; wide: boolean; onClose: () => void; onChanged: (toast: string) => void };

/** Names stay between panel reloads, so they do not flash "—". */
const nameCache: Record<string, string> = {};

// One ticket: its steps, details, what is needed, assign or move to another engineer (control room and admin),
// a link to the meter, and the history.
export function TicketPanel({ ticket: k, canAct, wide, onClose, onChanged }: Props) {
  const { t, lang } = useLanguage();
  const [hist, setHist] = useState<TicketEvent[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>(() => ({ ...nameCache }));
  const [failed, setFailed] = useState(false);
  const [engs, setEngs] = useState<TicketEngineer[] | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const canAssign = canAct && (k.status === "open" || k.status === "assigned");

  useEffect(() => {
    let live = true;
    ticketHistory(k.id).then(async (h) => {
      if (!live) return;
      setHist(h);
      const ids = [...h.flatMap((x) => [x.by, x.engineer]), k.opened_by].filter((x): x is string => !!x);
      const need = ids.filter((x) => !(x in nameCache));
      if (need.length) { Object.assign(nameCache, await personNames(need)); if (live) setNames({ ...nameCache }); }
    }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [k.id, k.opened_by, k.updated_at]);
  useEffect(() => { if (canAssign) ticketEngineers().then(setEngs, () => setEngs([])); }, [canAssign]);

  const by = (id: string | null) => (id && names[id]) || "—";
  const moving = !!k.engineer_id && !!pick && pick !== k.engineer_id;
  const pickName = engs?.find((x) => x.id === pick)?.full_name ?? "";

  const go = async () => {
    if (!pick || busy || pick === k.engineer_id) return;
    if (moving && !why.trim()) return setErr(t("tcWhyMoveNeed"));
    setBusy(true); setErr(null);
    try { await assignTicket(k.id, pick, moving ? why : ""); onChanged(t("tcAssignedToast").replace("{c}", k.code).replace("{n}", pickName)); }
    catch (e) {
      const s = e instanceof Error ? e.message : "";
      setErr(/fetch|network/i.test(s) ? t("hxNetwork") : t("hxMakeFailed").replace("{m}", s)); setBusy(false);
    }
  };

  const box = (title: string, v: React.ReactNode) => (
    <div className="rounded-xl border border-line p-2.5"><span className="mb-0.5 block text-[11px] text-muted">{title}</span><b className="text-[13px] font-semibold">{v}</b></div>
  );
  const step = TICKET_STATUSES.indexOf(k.status);
  const evTitle = (e: TicketEvent) => t(`tcH_${e.kind}` as StringKey).replace("{n}", by(e.engineer));
  const tone = (e: TicketEvent) => e.kind === "opened" ? "border-[#d49836]" : e.kind === "reassigned" ? "border-warn" : e.kind === "assigned" ? "border-[#1d5a9c]" : "border-navy-200";

  const shell = wide ? "flex h-full flex-col overflow-hidden rounded-card border border-line bg-paper shadow-card" : "fixed inset-0 z-40 flex flex-col bg-paper";
  return (
    <section className={shell} aria-label={k.code}>
      <div className="flex items-start gap-2 border-b border-line px-4 py-3">
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2"><b className="text-[17px]"><bdi>{k.code}</bdi></b><StatusChip s={k.status} /></span>
          <small className="block truncate text-[12.5px] text-muted"><bdi>{k.task_id}</bdi> · <bdi>{k.customer_name || k.customer_account}</bdi> · <bdi dir="ltr">{k.new_serial}</bdi></small>
        </span>
        <button type="button" onClick={onClose} aria-label={t("ifClose")} className="grid h-8 w-8 flex-none place-items-center rounded-full bg-paper-3"><Icon name="x" className="h-4 w-4" /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 [&>*]:shrink-0">
        <div className="mb-3 flex flex-wrap items-center gap-1" aria-label={t("tcColStatus")}>
          {TICKET_STATUSES.map((s, i) => (
            <span key={s} className="inline-flex items-center gap-1">
              <span className={`rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${i === step ? (s === "closed" ? "bg-navy text-white" : `${ST_CLS[s]} ring-1 ring-current`) : i < step ? "bg-paper-3 text-ink" : "bg-paper-3 text-muted"}`}>{t(`tcSt_${s}` as StringKey)}</span>
              {i < TICKET_STATUSES.length - 1 && <Icon name="chevron" className="h-3 w-3 text-muted ltr:-rotate-90 rtl:rotate-90" />}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          {box(t("tcColIssue"), t(`mtR_${k.issue_reason}` as StringKey))}
          {box(t("tcColPri"), <span className={k.priority === "urgent" ? "text-bad" : ""}>{t(`tcPr_${k.priority}`)}</span>)}
          {box(t("tcOpenedBy"), <>{by(k.opened_by)} · <bdi>{fmtDateTime(k.opened_at)}</bdi></>)}
          {box(t("tcColAge"), ago(k.opened_at, lang))}
        </div>
        {k.issue_note && k.issue_note !== (k.need ?? "").slice(0, 300) && <p className="mb-0 mt-2 text-[12.5px] text-muted"><bdi dir="auto">{k.issue_note}</bdi></p>}
        {k.need && (
          <>
            <div className="mb-1.5 mt-4 text-[12px] font-semibold text-muted">{t("tcNeed")}</div>
            <p className="m-0 whitespace-pre-line rounded-xl border border-line px-3 py-2.5 text-[13.5px]"><bdi dir="auto">{k.need}</bdi></p>
          </>
        )}
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Link to={`/meters?open=${k.installation_id}`} className="inline-flex items-center gap-1.5 rounded-ctl border border-line px-3 py-1.5 text-[12.5px] font-semibold text-navy"><Icon name="meters" className="h-4 w-4" />{t("tcOpenMeter")}</Link>
          {k.latitude != null && k.longitude != null && (
            <a href={`https://www.google.com/maps?q=${k.latitude},${k.longitude}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-ctl border border-line px-3 py-1.5 text-[12.5px] font-semibold text-navy"><Icon name="pin" className="h-4 w-4" />{t("tcOpenMap")} ↗</a>
          )}
        </div>
        {canAssign && (
          <>
            <div className="mb-1.5 mt-4 text-[12px] font-semibold text-muted">{t(k.engineer_id ? "tcMoveT" : "tcAssignT")}</div>
            {!engs ? <p className="text-sm text-muted">{t("loading")}</p> : !engs.length ? <p className="m-0 text-[12.5px] text-warn">{t("tcNoEngs")}</p> : (
              <div className="flex flex-col gap-1.5" role="radiogroup" aria-label={t("tcAssignT")}>
                {engs.map((x) => {
                  const on = (pick ?? k.engineer_id) === x.id;
                  return (
                    <button key={x.id} type="button" role="radio" aria-checked={on} onClick={() => { setPick(x.id); setErr(null); }}
                      className={`flex items-center gap-2.5 rounded-xl border-[1.5px] px-3 py-2 text-start text-[13.5px] ${on ? "border-navy bg-[#eef2f8] font-semibold" : "border-line bg-paper"}`}>
                      <span className={`h-4 w-4 flex-none rounded-full ${on ? "border-[5px] border-navy" : "border-2 border-line-2"}`} />
                      <span className="flex-1"><bdi>{x.full_name}</bdi></span>
                      <small className="text-[11.5px] text-muted">{x.open_count ? t("tcOpenN").replace("{n}", String(x.open_count)) : "0"}</small>
                    </button>
                  );
                })}
              </div>
            )}
            {moving && (
              <textarea value={why} onChange={(e) => { setWhy(e.target.value); setErr(null); }} rows={2} maxLength={500} placeholder={t("tcWhyMove")} aria-label={t("tcWhyMove")}
                className="mt-2 w-full rounded-ctl border border-line bg-paper px-3 py-2 text-[14px] outline-none focus:border-navy-600" />
            )}
            {err && <p className="m-0 mt-1.5 text-[12.5px] text-bad" role="alert">{err}</p>}
            {pick && pick !== k.engineer_id && (
              <button type="button" disabled={busy} onClick={() => void go()} className="mt-2 inline-flex items-center gap-2 rounded-ctl bg-navy px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
                <Icon name="user" className="h-4 w-4" />{t(moving ? "tcMoveGo" : "tcAssignGo").replace("{n}", pickName)}
              </button>
            )}
            <p className="mb-0 mt-2 text-[12px] text-muted">{t("tcAssignNote")}</p>
          </>
        )}
        <p className="mb-0 mt-3 rounded-xl border border-dashed border-line-2 px-3 py-2 text-[12px] text-muted">{t("tcLater")}</p>
        <div className="mb-2 mt-4 text-[12px] font-semibold text-muted">{t("tcHistT")}</div>
        {failed ? <p className="text-sm text-bad">{t("hxLoadFailed")}</p> : !hist ? <p className="text-sm text-muted">{t("loading")}</p> : (
          <div className="relative ps-[18px] before:absolute before:bottom-1.5 before:start-[5px] before:top-1.5 before:w-0.5 before:bg-line">
            {hist.map((e, i) => (
              <div key={i} className="relative mb-2.5 text-[12.5px]">
                <span className={`absolute -start-[17px] top-[5px] h-2.5 w-2.5 rounded-full border-2 bg-paper ${tone(e)}`} />
                <b className="font-semibold">{evTitle(e)}</b>
                <small className="block text-[11.5px] text-muted">{by(e.by)} · <bdi>{fmtDateTime(e.at)}</bdi></small>
                {e.note && <small className="block text-[11.5px] text-ink"><bdi dir="auto">{e.note}</bdi></small>}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
