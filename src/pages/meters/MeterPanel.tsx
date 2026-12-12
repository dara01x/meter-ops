import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { fmtDateTime } from "@/lib/dates";
import { personNames } from "@/data/lists";
import { closeIssue, markComm, meterHistory, type ControlMeter, type HistoryItem } from "@/data/control";
import { Chip, HX_CHIP } from "./meterBits";
import { ago, daysKey, staleDays } from "./metersModel";
import { IssueDialog } from "./IssueDialog";
import { Link } from "react-router-dom";
import type { Ticket } from "@/data/tickets";
import { OpenTicketDialog } from "@/pages/tickets/OpenTicketDialog";

type Props = { meter: ControlMeter; ticket: Ticket | null; canAct: boolean; wide: boolean; onClose: () => void; onChanged: (toast: string) => void };

const REVIEW: Record<string, StringKey> = {
  sent: "mtHvSent", accepted: "mtHvAccepted", returned: "mtHvReturned", sent_again: "mtHvSentAgain", reopened: "mtHvReopened", edited: "mtHvEdited",
};

// One meter: its four statuses with time and who, update communication by hand, record or close a technical issue,
// and the full history (review, HEXING files and results, communication checks, issues).
/** Names stay between panel reloads, so they do not flash "—". */
const nameCache: Record<string, string> = {};

export function MeterPanel({ meter: m, ticket, canAct, wide, onClose, onChanged }: Props) {
  const { t, lang } = useLanguage();
  const [hist, setHist] = useState<HistoryItem[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>(() => ({ ...nameCache }));
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState<null | "yes" | "no" | "close">(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [issueOpen, setIssueOpen] = useState(false);
  const [ticketOpen, setTicketOpen] = useState(false);
  const [client] = useState(() => crypto.randomUUID());

  useEffect(() => {
    let live = true;
    meterHistory(m.id).then(async (h) => {
      if (!live) return;
      setHist(h);
      const ids = [...h.map((x) => x.by), m.reviewed_by, m.issue_by].filter((x): x is string => !!x);
      const need = ids.filter((x) => !(x in nameCache));
      if (need.length) { Object.assign(nameCache, await personNames(need)); if (live) setNames({ ...nameCache }); }
    }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [m.id, m.reviewed_by, m.issue_by]);

  const by = (id: string | null) => (id && names[id]) || "—";
  const fail = (e: unknown) => {
    const s = e instanceof Error ? e.message : "";
    setErr(/fetch|network/i.test(s) ? t("hxNetwork") : t("hxMakeFailed").replace("{m}", s)); setBusy(false);
  };
  const go = async () => {
    if (!mode || busy) return;
    if (mode === "close" && !note.trim()) return setErr(t("mtCloseNeed"));
    setBusy(true); setErr(null);
    try {
      if (mode === "close") { await closeIssue(m.issue_id!, note); onChanged(t("mtClosedToast")); }
      else { await markComm(m.id, mode === "yes", note, client); onChanged(t("mtMarkedToast").replace("{s}", t(mode === "yes" ? "mtComm1" : "mtComm0"))); }
    } catch (e) { fail(e); }
  };
  const stop = () => { setMode(null); setNote(""); setErr(null); };

  const hxc = HX_CHIP[m.hexing];
  const box = (title: string, chip: React.ReactNode, sub: string | null, bad = false) => (
    <div className={`rounded-xl border p-2.5 text-[12px] ${bad ? "border-[#f1c4bf] bg-[#fffafa]" : "border-line"}`}>
      <span className="mb-1 block text-[11px] text-muted">{title}</span>{chip}
      {sub && <small className="mt-1 block text-[11px] text-muted">{sub}</small>}
    </div>
  );

  const line = (h: HistoryItem, i: number) => {
    let title = "", tone = "border-navy-200";
    if (h.kind === "review") { title = t(REVIEW[h.what] ?? "mtHvEdited"); tone = h.what === "accepted" ? "border-ok bg-ok" : h.what === "returned" ? "border-bad" : "border-navy-200"; }
    else if (h.kind === "file") { title = t("mtHFile").replace("{c}", h.ref ?? ""); tone = "border-[#1d5a9c]"; }
    else if (h.kind === "result") { title = t(h.what === "registered" ? "mtHResultOk" : "mtHResultBad"); tone = h.what === "registered" ? "border-ok bg-ok" : "border-bad"; }
    else if (h.kind === "comm") { title = t(h.what === "yes" ? "mtComm1" : "mtComm0"); tone = h.what === "yes" ? "border-ok bg-ok" : "border-bad"; }
    else if (h.kind === "issue_open") { title = t("mtHIssueOpen").replace("{r}", t(`mtR_${h.what}` as StringKey)); tone = "border-[#d49836]"; }
    else { title = t("mtHIssueClose"); tone = "border-ok bg-ok"; }
    const src = h.kind === "comm" ? (h.ref ?? t("mtByHand")) : h.kind === "result" ? h.ref : null;
    const tag = h.undone ? t(h.kind === "file" ? "mtHCancelled" : "mtHUndone") : null;
    return (
      <div key={i} className={`relative mb-2.5 text-[12.5px] ${h.undone ? "opacity-60" : ""}`}>
        <span className={`absolute -start-[17px] top-[5px] h-2.5 w-2.5 rounded-full border-2 bg-paper ${tone}`} />
        <b className={`font-semibold ${h.undone ? "line-through" : ""}`}>{title}</b>{tag && <small className="ms-1.5 rounded-full bg-paper-3 px-1.5 text-[10.5px] text-muted">{tag}</small>}
        <small className="block text-[11.5px] text-muted">{by(h.by)} · <bdi>{fmtDateTime(h.at)}</bdi>{src && <> · <bdi dir="auto">{src}</bdi></>}</small>
        {h.note && <small className="block text-[11.5px] text-ink"><bdi dir="auto">{h.note}</bdi></small>}
      </div>
    );
  };

  const shell = wide ? "flex h-full flex-col overflow-hidden rounded-card border border-line bg-paper shadow-card" : "fixed inset-0 z-40 flex flex-col bg-paper";
  return (
    <section className={shell} aria-label={m.task_id}>
      <div className="flex items-start gap-2 border-b border-line px-4 py-3">
        <span className="min-w-0 flex-1">
          <b className="block text-[17px]"><bdi>{m.task_id}</bdi></b>
          <small className="block truncate text-[12.5px] text-muted"><bdi>{m.customer_name || m.customer_account}</bdi> · <bdi dir="ltr">{m.new_serial}</bdi> · <bdi>{m.team}</bdi></small>
        </span>
        <button type="button" onClick={onClose} aria-label={t("ifClose")} className="grid h-8 w-8 flex-none place-items-center rounded-full bg-paper-3"><Icon name="x" className="h-4 w-4" /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 [&>*]:shrink-0">
        {m.updated_at && (
          <p className="mb-2 mt-0 flex items-center gap-1.5 text-[12px] text-muted"><Icon name="clock" className="h-3.5 w-3.5" />
            {t("mtUpdLine").replace("{a}", ago(m.updated_at, lang)).replace("{d}", fmtDateTime(m.updated_at))}</p>
        )}
        {m.outdated && (() => {
          const [k, v] = daysKey(staleDays(m) ?? 0), d = t(k).replace("{n}", v);
          return <div className="mb-2.5"><Chip cls="whitespace-normal border border-dashed border-gold bg-[#fff1d6] text-warn" icon="clock" text={t(m.comm_at ? "mtOldWhy" : "mtOldWhyReg").replace("{d}", d)} /></div>;
        })()}
        <div className="grid grid-cols-2 gap-2">
          {box(t("mtStAccepted"), <Chip cls="bg-[#e5f3ea] text-ok" icon="check" text={t("mtHvAccepted")} />, m.reviewed_at ? `${by(m.reviewed_by)} · ${fmtDateTime(m.reviewed_at)}` : null)}
          {box("HEXING", <Chip cls={hxc[1]} icon={hxc[2]} text={t(hxc[0])} />,
            [m.hexing_file, m.hexing_at && fmtDateTime(m.hexing_at), m.hexing === "refused" ? m.hexing_msg : null].filter(Boolean).join(" · ") || null, m.hexing === "refused")}
          {box(t("mtStComm"), m.comm === null ? <Chip cls="bg-paper-3 text-muted" text={t("mtCommNone")} /> : <Chip cls={m.comm ? "bg-[#e5f3ea] text-ok" : "bg-[#fbe9e3] text-bad"} icon={m.comm ? "check" : "x"} text={t(m.comm ? "mtComm1" : "mtComm0")} />,
            m.comm_at ? [t("mtCheckedOn").replace("{d}", fmtDateTime(m.comm_at)), m.comm_hand ? t("mtByHand") : null, m.comm_seen_at ? t("mtSeenOn").replace("{d}", fmtDateTime(m.comm_seen_at)) : null].filter(Boolean).join(" · ") : null, m.comm === false)}
          {box(t("mtStIssue"), m.issue_id ? <Chip cls="bg-[#fbf1de] text-[#8a5f13]" icon="alert" text={t("mtIssueOpen")} /> : <Chip cls="bg-paper-3 text-muted" text={t("mtIssueNone")} />,
            m.issue_id ? [t(`mtR_${m.issue_reason}` as StringKey), m.issue_note, by(m.issue_by), m.issue_at && fmtDateTime(m.issue_at)].filter(Boolean).join(" · ") : null)}
        </div>
        {canAct && !mode && (
          <>
            <div className="mb-1.5 mt-4 text-[12px] font-semibold text-muted">{t("mtUpdate")}</div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => setMode("yes")} className="inline-flex items-center gap-1.5 rounded-ctl border border-[#9fd0b1] bg-paper px-3 py-2 text-[12.5px] font-semibold text-ok"><Icon name="check" className="h-4 w-4" />{t("mtComm1")}</button>
              <button type="button" onClick={() => setMode("no")} className="inline-flex items-center gap-1.5 rounded-ctl border border-[#e9a39b] bg-paper px-3 py-2 text-[12.5px] font-semibold text-bad"><Icon name="x" className="h-4 w-4" />{t("mtComm0")}</button>
              {m.issue_id && !ticket && <button type="button" onClick={() => setMode("close")} className="inline-flex items-center gap-1.5 rounded-ctl border border-line bg-paper px-3 py-2 text-[12.5px] font-semibold"><Icon name="check" className="h-4 w-4" />{t("mtCloseIssue")}</button>}
              {!m.issue_id && <button type="button" onClick={() => setIssueOpen(true)} className="inline-flex items-center gap-1.5 rounded-ctl border border-[#e6c78e] bg-paper px-3 py-2 text-[12.5px] font-semibold text-[#8a5f13]"><Icon name="alert" className="h-4 w-4" />{t("mtOpenIssue")}</button>}
              {!ticket && <button type="button" onClick={() => setTicketOpen(true)} className="inline-flex items-center gap-1.5 rounded-ctl bg-navy px-3 py-2 text-[12.5px] font-semibold text-white"><Icon name="tickets" className="h-4 w-4" />{t("tcDlgT")}</button>}
            </div>
          </>
        )}
        {ticket && (
          <Link to={`/tickets?open=${ticket.id}`} className="mt-3 flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-[12.5px] hover:bg-paper-2">
            <Icon name="tickets" className="h-4 w-4 text-navy" /><span className="flex-1">{t("tcIssueWithTicket").replace("{c}", ticket.code)}</span>
            <b className="text-[12px] text-navy"><bdi>{ticket.code}</bdi></b>
          </Link>
        )}
        <div className="mb-2 mt-4 text-[12px] font-semibold text-muted">{t("mtHistory")}</div>
        {failed ? <p className="text-sm text-bad">{t("hxLoadFailed")}</p> : !hist ? <p className="text-sm text-muted">{t("loading")}</p> : (
          <div className="relative ps-[18px] before:absolute before:bottom-1.5 before:start-[5px] before:top-1.5 before:w-0.5 before:bg-line">{hist.map(line)}</div>
        )}
      </div>
      {mode && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
          <textarea value={note} onChange={(e) => { setNote(e.target.value); setErr(null); }} rows={2} maxLength={300} autoFocus
            aria-label={t(mode === "close" ? "mtCloseNote" : "mtMarkNote")} placeholder={t(mode === "close" ? "mtCloseNote" : "mtMarkNote")}
            className="w-full rounded-ctl border border-line bg-paper px-3 py-2 text-[14px] outline-none focus:border-navy-600" />
          {err && <p className="m-0 w-full text-[12.5px] text-bad" role="alert">{err}</p>}
          <button type="button" disabled={busy} onClick={() => void go()}
            className={`inline-flex flex-1 items-center justify-center gap-2 rounded-ctl px-4 py-2.5 text-sm font-semibold text-white ${mode === "no" ? "bg-bad" : mode === "yes" ? "bg-ok" : "bg-navy"}`}>
            {mode === "close" ? t("mtCloseIssue") : t("mtMarkGo").replace("{s}", t(mode === "yes" ? "mtComm1" : "mtComm0"))}
          </button>
          <button type="button" disabled={busy} onClick={stop} className="rounded-ctl border border-line px-4 py-2.5 text-sm">{t("cancel")}</button>
        </div>
      )}
      {ticketOpen && <OpenTicketDialog meter={m} onClose={() => setTicketOpen(false)} onDone={(k) => { setTicketOpen(false); onChanged(t("tcOpenedToast").replace("{c}", k.code)); }} />}
      {issueOpen && <IssueDialog meter={m} onClose={() => setIssueOpen(false)} onDone={() => { setIssueOpen(false); onChanged(t("mtIssueToast")); }} />}
    </section>
  );
}
