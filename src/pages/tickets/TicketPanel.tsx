import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { usePerson } from "@/app/session";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { fmtDateTime } from "@/lib/dates";
import { shrinkPhoto } from "@/lib/photo";
import { personNames } from "@/data/lists";
import {
  assignTicket, checkTicket, reopenTicket, repairTicket, sendTicketCheck, startTicket, ticketEngineers, ticketHistory, ticketPhotoUrls,
  TICKET_STATUSES, unrepairTicket, uploadTicketPhoto, type Ticket, type TicketEngineer, type TicketEvent,
} from "@/data/tickets";
import { ago } from "@/pages/meters/metersModel";
import { span, ticketTimes } from "./ticketsModel";
import { ST_CLS, StatusChip } from "./ticketBits";

type Props = { ticket: Ticket; canAct: boolean; wide: boolean; onClose: () => void; onChanged: (toast: string) => void };

/** Names stay between panel reloads, so they do not flash "—". */
const nameCache: Record<string, string> = {};

/** A photo on the repair form: one already uploaded (path) or a new one taken now (blob). */
type Shot = { path: string } | { blob: Blob; url: string };

// One ticket: its steps, details, what is needed, a link to the meter, and the history. The engineer of the ticket
// starts the work, records the repair with photos and sends it for the check; the control room and the admin assign
// or move it, check it (fixed / not fixed) and reopen a closed one.
export function TicketPanel({ ticket: k, canAct, wide, onClose, onChanged }: Props) {
  const { t, lang } = useLanguage();
  const me = usePerson();
  const [hist, setHist] = useState<TicketEvent[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>(() => ({ ...nameCache }));
  const [failed, setFailed] = useState(false);
  const [engs, setEngs] = useState<TicketEngineer[] | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState(k.repair_note ?? "");
  const [shots, setShots] = useState<Shot[]>(() => (k.repair_photos ?? []).map((path) => ({ path })));
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [reopening, setReopening] = useState(false);

  const canAssign = canAct && (k.status === "open" || k.status === "assigned" || k.status === "in_progress");
  const canReopen = canAct && k.status === "closed";
  const isWorker = !!k.engineer_id && ((me.role === "engineer" && k.engineer_id === me.id) || me.role === "admin");
  const needEngs = canAssign || (canReopen && reopening);

  useEffect(() => {
    let live = true;
    ticketHistory(k.id).then(async (h) => {
      if (!live) return;
      setHist(h);
      const ids = [...h.flatMap((x) => [x.by, x.engineer]), k.opened_by, k.closed_by].filter((x): x is string => !!x);
      const need = ids.filter((x) => !(x in nameCache));
      if (need.length) { Object.assign(nameCache, await personNames(need)); if (live) setNames({ ...nameCache }); }
    }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [k.id, k.opened_by, k.closed_by, k.updated_at]);
  useEffect(() => { if (needEngs && !engs) ticketEngineers().then(setEngs, () => setEngs([])); }, [needEngs, engs]);
  useEffect(() => {
    if (!k.repair_photos?.length) return;
    let live = true;
    ticketPhotoUrls(k.repair_photos).then((u) => { if (live) setUrls(u); }, () => undefined);
    return () => { live = false; };
  }, [k.repair_photos]);
  useEffect(() => () => { for (const s of shots) if ("url" in s) URL.revokeObjectURL(s.url); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const by = (id: string | null) => (id && names[id]) || "—";
  const moving = !!k.engineer_id && !!pick && pick !== k.engineer_id;
  const pickName = (id: string | null) => engs?.find((x) => x.id === id)?.full_name ?? "";
  const fail = (e: unknown) => {
    const s = e instanceof Error ? e.message : "";
    setErr(/fetch|network/i.test(s) ? t("tcNetwork") : t("hxMakeFailed").replace("{m}", s)); setBusy(false);
  };
  /** Run one step; on success the page reloads the list and shows the toast. */
  const run = async (f: () => Promise<unknown>, toast: StringKey, n = "") => {
    if (busy) return;
    setBusy(true); setErr(null);
    try { await f(); onChanged(t(toast).replace("{c}", k.code).replace("{n}", n)); } catch (e) { fail(e); }
  };

  const assign = () => {
    if (!pick || pick === k.engineer_id) return;
    if (moving && !why.trim()) return setErr(t("tcWhyMoveNeed"));
    void run(() => assignTicket(k.id, pick, moving ? why : ""), "tcAssignedToast", pickName(pick));
  };
  const repair = () => {
    if (!note.trim()) return setErr(t("tcNoteNeed"));
    if (!shots.length) return setErr(t("tcPhotoNeed"));
    void run(async () => {
      const paths: string[] = [];
      for (const s of shots) {
        if ("path" in s) { paths.push(s.path); continue; }
        try { paths.push(await uploadTicketPhoto(k.id, s.blob)); } catch (e) { throw new Error(e instanceof Error && /fetch|network/i.test(e.message) ? e.message : t("tcUploadFail")); }
      }
      await repairTicket(k.id, note, paths);
    }, "tcRepairedToast");
  };
  const check = (ok: boolean) => {
    if (!why.trim()) return setErr(t(ok ? "tcCheckNoteNeed" : "tcWhyNoNeed"));
    void run(() => checkTicket(k.id, ok, why), ok ? "tcClosedToast" : "tcNotFixedToast", k.engineer_name ?? "");
  };
  const reopen = () => {
    const to = pick ?? k.engineer_id;
    if (!why.trim()) return setErr(t("tcReopenNeed"));
    if (!to || !engs?.some((x) => x.id === to)) return setErr(t("tcReopenPick"));
    void run(() => reopenTicket(k.id, why, to), "tcReopenedToast", pickName(to));
  };
  const addShot = async (f: File | undefined) => {
    if (!f || shots.length >= 3) return;
    setErr(null);
    try { const blob = await shrinkPhoto(f); setShots((p) => [...p, { blob, url: URL.createObjectURL(blob) }].slice(0, 3)); } catch { /* not an image */ }
  };
  const dropShot = (i: number) => setShots((p) => {
    const s = p[i];
    if (s && "url" in s) URL.revokeObjectURL(s.url);
    return p.filter((_, j) => j !== i);
  });

  const box = (title: string, v: React.ReactNode) => (
    <div className="rounded-xl border border-line p-2.5"><span className="mb-0.5 block text-[11px] text-muted">{title}</span><b className="text-[13px] font-semibold">{v}</b></div>
  );
  const label = (s: string) => <div className="mb-1.5 mt-4 text-[12px] font-semibold text-muted">{s}</div>;
  const area = (v: string, set: (s: string) => void, ph: string) => (
    <textarea value={v} onChange={(e) => { set(e.target.value); setErr(null); }} rows={2} maxLength={500} placeholder={ph} aria-label={ph}
      className="w-full rounded-ctl border border-line bg-paper px-3 py-2 text-[14px] outline-none focus:border-navy-600" />
  );
  const btn = "inline-flex items-center justify-center gap-2 rounded-ctl px-4 py-2.5 text-sm font-semibold disabled:opacity-50";
  const banner = (icon: "clock" | "check", text: string, cls: string) => (
    <p className={`m-0 mt-4 flex items-center gap-2 rounded-xl px-3 py-2 text-[12.5px] font-semibold ${cls}`}><Icon name={icon} className="h-4 w-4 flex-none" />{text}</p>
  );
  const photoTiles = (paths: string[]) => (
    <div className="grid grid-cols-3 gap-[7px]">
      {paths.map((p) => (
        <a key={p} href={urls[p]} target="_blank" rel="noopener noreferrer" className="relative block aspect-square overflow-hidden rounded-[13px] bg-navy-700">
          {urls[p] ? <img src={urls[p]} alt={t("tcPhL")} className="absolute inset-0 h-full w-full object-cover" /> : <Icon name="camera" className="absolute inset-0 m-auto h-5 w-5 text-white/60" />}
        </a>
      ))}
    </div>
  );
  const engList = (current: string | null, markSame = false) => (
    !engs ? <p className="text-sm text-muted">{t("loading")}</p> : !engs.length ? <p className="m-0 text-[12.5px] text-warn">{t("tcNoEngs")}</p> : (
      <div className="flex flex-col gap-1.5" role="radiogroup" aria-label={t("tcAssignT")}>
        {engs.map((x) => {
          const on = (pick ?? current) === x.id;
          return (
            <button key={x.id} type="button" role="radio" aria-checked={on} onClick={() => { setPick(x.id); setErr(null); }}
              className={`flex items-center gap-2.5 rounded-xl border-[1.5px] px-3 py-2 text-start text-[13.5px] ${on ? "border-navy bg-[#eef2f8] font-semibold" : "border-line bg-paper"}`}>
              <span className={`h-4 w-4 flex-none rounded-full ${on ? "border-[5px] border-navy" : "border-2 border-line-2"}`} />
              <span className="flex-1"><bdi>{x.full_name}</bdi>{markSame && x.id === k.engineer_id && <small className="ms-1.5 text-[11.5px] font-normal text-muted">{t("tcSameEng")}</small>}</span>
              <small className="text-[11.5px] text-muted">{x.open_count ? t("tcOpenN").replace("{n}", String(x.open_count)) : "0"}</small>
            </button>
          );
        })}
      </div>
    )
  );
  const error = err && <p className="m-0 mt-1.5 text-[12.5px] text-bad" role="alert">{err}</p>;

  const step = TICKET_STATUSES.indexOf(k.status);
  const times = ticketTimes(k);
  const evTitle = (e: TicketEvent) => t(`tcH_${e.kind}` as StringKey).replace("{n}", by(e.engineer));
  const TONE: Record<TicketEvent["kind"], string> = {
    opened: "border-[#d49836]", assigned: "border-[#1d5a9c]", reassigned: "border-warn", started: "border-[#8a5f13]", repaired: "border-ok",
    sent_check: "border-[#6a3fa0]", checked_ok: "border-ok", checked_bad: "border-bad", closed: "border-navy", reopened: "border-warn",
  };
  const comm = k.comm == null ? t("tcCommNone") : k.comm ? t("tcCommYes") : t("tcCommNo");
  const showFix = !!k.repair_note && (k.status === "waiting_check" || k.status === "closed" || (k.status === "repaired" && !isWorker));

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
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-24 pt-3 lg:pb-3 [&>*]:shrink-0">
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
          {k.status === "closed" ? box(t("tcClosedBy"), <>{by(k.closed_by)} · <bdi>{k.closed_at ? fmtDateTime(k.closed_at) : "—"}</bdi></>)
            : box(t("tcColPri"), <span className={k.priority === "urgent" ? "text-bad" : ""}>{t(`tcPr_${k.priority}`)}</span>)}
          {k.status === "waiting_check" ? box(t("tcColEng"), <bdi>{k.engineer_name ?? "—"}</bdi>) : box(t("tcOpenedBy"), <>{by(k.opened_by)} · <bdi>{fmtDateTime(k.opened_at)}</bdi></>)}
          {k.status === "waiting_check" ? box(t("tcSentAt"), ago(k.sent_check_at, lang))
            : k.status === "closed" ? box(t("tcWhole"), span(times.whole, lang)) : box(t("tcColAge"), ago(k.opened_at, lang))}
        </div>
        {k.issue_note && k.issue_note !== (k.need ?? "").slice(0, 300) && <p className="mb-0 mt-2 text-[12.5px] text-muted"><bdi dir="auto">{k.issue_note}</bdi></p>}
        {k.need && (
          <>
            {label(t("tcNeed"))}
            <p className="m-0 whitespace-pre-line rounded-xl border border-line px-3 py-2.5 text-[13.5px]"><bdi dir="auto">{k.need}</bdi></p>
          </>
        )}
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Link to={`/meters?open=${k.installation_id}`} className="inline-flex items-center gap-1.5 rounded-ctl border border-line px-3 py-1.5 text-[12.5px] font-semibold text-navy"><Icon name="meters" className="h-4 w-4" />{t("tcOpenMeter")}</Link>
          {k.latitude != null && k.longitude != null && (
            <a href={`https://www.google.com/maps?q=${k.latitude},${k.longitude}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-ctl border border-line px-3 py-1.5 text-[12.5px] font-semibold text-navy"><Icon name="pin" className="h-4 w-4" />{t("tcOpenMap")} ↗</a>
          )}
        </div>

        {/* The engineer's steps */}
        {isWorker && k.status === "assigned" && (
          <>
            {k.assigned_at && banner("clock", t("tcAssignedAgo").replace("{a}", ago(k.assigned_at, lang)), "bg-[#e8f0fa] text-[#1d5a9c]")}
            <button type="button" disabled={busy} onClick={() => void run(() => startTicket(k.id), "tcStartedToast")} className={`${btn} mt-3 w-full bg-navy text-white`}>
              <Icon name="play" className="h-4 w-4" />{t("tcStart")}
            </button>
            <p className="mb-0 mt-1.5 text-[12px] text-muted">{t("tcStartNote")}</p>
            {error}
          </>
        )}
        {isWorker && k.status === "in_progress" && (
          <>
            {banner("clock", t("tcStartedAgo").replace("{a}", ago(k.started_at, lang)), "bg-[#fbf1de] text-[#8a5f13]")}
            {hist?.[0]?.kind === "checked_bad" && (
              <p className="m-0 mt-2 rounded-xl border border-[#f0c4b8] bg-[#fbe9e3] px-3 py-2 text-[12.5px] text-bad" role="status">
                <b>{t("tcSentBack")}</b> <bdi dir="auto">{hist[0].note}</bdi>
              </p>
            )}
            {label(t("tcDoneL"))}
            {area(note, setNote, t("tcDoneL"))}
            {label(t("tcPhotosL"))}
            <div className="grid grid-cols-3 gap-[7px]">
              {shots.map((s, i) => {
                const src = "url" in s ? s.url : urls[s.path];
                return (
                  <div key={"url" in s ? s.url : s.path} className="relative aspect-square overflow-hidden rounded-[13px] bg-navy-700">
                    {src ? <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <Icon name="camera" className="absolute inset-0 m-auto h-5 w-5 text-white/60" />}
                    <button type="button" onClick={() => dropShot(i)} aria-label={t("tcRemovePh")} className="absolute end-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/55 text-white"><Icon name="x" className="h-3.5 w-3.5" /></button>
                  </div>
                );
              })}
              {shots.length < 3 && (
                <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-[13px] border-[1.5px] border-dashed border-line-2 text-[12px] font-semibold text-navy">
                  <Icon name="camera" className="h-5 w-5" />{t("tcAddPh")}
                  <input type="file" accept="image/*" capture="environment" className="sr-only" aria-label={t("tcAddPh")} onChange={(e) => { void addShot(e.target.files?.[0]); e.target.value = ""; }} />
                </label>
              )}
            </div>
            {error}
            <button type="button" disabled={busy} onClick={repair} className={`${btn} mt-3 w-full bg-navy text-white`}>
              <Icon name="check" className="h-4 w-4" />{busy ? t("tcSaving") : t("tcDone")}
            </button>
          </>
        )}
        {isWorker && k.status === "repaired" && (
          <>
            {banner("check", t("tcRepAgo").replace("{a}", ago(k.repaired_at, lang)), "bg-[#e5f3ea] text-ok")}
            {label(t("tcFixedL"))}
            <p className="m-0 whitespace-pre-line rounded-xl border border-line px-3 py-2.5 text-[13.5px]"><bdi dir="auto">{k.repair_note}</bdi></p>
            {!!k.repair_photos?.length && <div className="mt-2">{photoTiles(k.repair_photos)}</div>}
            <p className="mb-0 mt-3 text-[12px] text-muted">{t("tcRepNote")}</p>
            {error}
            <button type="button" disabled={busy} onClick={() => void run(() => sendTicketCheck(k.id), "tcSentToast")} className={`${btn} mt-2 w-full bg-navy text-white`}>
              <Icon name="send" className="h-4 w-4" />{t("tcSend")}
            </button>
            <button type="button" disabled={busy} onClick={() => void run(() => unrepairTicket(k.id), "tcBackToast")} className={`${btn} mt-2 w-full border border-line text-navy`}>
              <Icon name="undo" className="h-4 w-4" />{t("tcBack")}
            </button>
          </>
        )}
        {isWorker && !canAct && k.status === "waiting_check" && banner("clock", t("tcWaitEng"), "bg-[#efe8f8] text-[#6a3fa0]")}

        {/* What was fixed (for everyone once it is sent) */}
        {showFix && (
          <>
            {label(t("tcFixedL"))}
            <p className="m-0 whitespace-pre-line rounded-xl border border-line px-3 py-2.5 text-[13.5px]"><bdi dir="auto">{k.repair_note}</bdi></p>
            {!!k.repair_photos?.length && <>{label(`${t("tcPhL")} (${k.repair_photos.length})`)}{photoTiles(k.repair_photos)}</>}
          </>
        )}
        {(k.status === "waiting_check" || k.status === "closed") && (times.toStart != null || times.repair != null) && (
          <>
            {label(t("tcTimes"))}
            <div className="flex flex-wrap gap-1.5 text-[12px]">
              {times.toStart != null && <span className="rounded-full bg-paper-3 px-2.5 py-1">{t("tcDurStart").replace("{d}", span(times.toStart, lang))}</span>}
              {times.repair != null && <span className="rounded-full bg-paper-3 px-2.5 py-1">{t("tcDurRep").replace("{d}", span(times.repair, lang))}</span>}
              {k.status !== "closed" && <span className="rounded-full bg-paper-3 px-2.5 py-1">{t("tcDurSoFar").replace("{d}", span(times.whole, lang))}</span>}
            </div>
          </>
        )}

        {/* The control room's check */}
        {canAct && k.status === "waiting_check" && (
          <>
            {label(t("tcNowL"))}
            <p className={`m-0 flex flex-wrap items-center gap-x-2 rounded-xl border px-3 py-2 text-[13px] ${k.comm ? "border-[#bfe0cb] bg-[#e5f3ea]" : k.comm === false ? "border-[#f0c4b8] bg-[#fbe9e3]" : "border-line"}`}>
              <b className={k.comm ? "text-ok" : k.comm === false ? "text-bad" : "text-muted"}>{comm}</b>
              {k.comm_at && <span className="text-muted">· {t("tcCommAt").replace("{d}", fmtDateTime(k.comm_at))}{k.repaired_at && Date.parse(k.comm_at) < Date.parse(k.repaired_at) ? ` · ${t("tcCommBefore")}` : ""}</span>}
            </p>
            {label(t("tcCheckT"))}
            {area(why, setWhy, t("tcCheckNote"))}
            {error}
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button type="button" disabled={busy} onClick={() => check(true)} className={`${btn} bg-ok text-white`}><Icon name="check" className="h-4 w-4" />{t("tcOk")}</button>
              <button type="button" disabled={busy} onClick={() => check(false)} className={`${btn} border border-[#f0c4b8] bg-[#fbe9e3] text-bad`}><Icon name="undo" className="h-4 w-4" />{t("tcNo")}</button>
            </div>
            <p className="mb-0 mt-2 text-[12px] text-muted">{t("tcCheckHelp")}</p>
          </>
        )}

        {/* Assign, or move to another engineer */}
        {canAssign && (
          <>
            {label(t(k.engineer_id ? "tcMoveT" : "tcAssignT"))}
            {engList(k.engineer_id)}
            {moving && <div className="mt-2">{area(why, setWhy, t("tcWhyMove"))}</div>}
            {error}
            {pick && pick !== k.engineer_id && (
              <button type="button" disabled={busy} onClick={assign} className={`${btn} mt-2 bg-navy text-white`}>
                <Icon name="user" className="h-4 w-4" />{t(moving ? "tcMoveGo" : "tcAssignGo").replace("{n}", pickName(pick))}
              </button>
            )}
            <p className="mb-0 mt-2 text-[12px] text-muted">{t(k.status === "in_progress" ? "tcMoveNoteWork" : "tcAssignNote")}</p>
          </>
        )}

        {/* Reopen a closed ticket */}
        {canReopen && (!reopening ? (
          <button type="button" onClick={() => setReopening(true)} className={`${btn} mt-4 border border-line text-navy`}><Icon name="undo" className="h-4 w-4" />{t("tcReopenT")}</button>
        ) : (
          <>
            {label(t("tcReopenL"))}
            {area(why, setWhy, t("tcReopenL"))}
            {label(t("tcReopenTo"))}
            {engList(k.engineer_id, true)}
            {error}
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={reopen} className={`${btn} bg-navy text-white`}><Icon name="undo" className="h-4 w-4" />{t("tcReopenGo").replace("{n}", pickName(pick ?? k.engineer_id))}</button>
              <button type="button" disabled={busy} onClick={() => { setReopening(false); setWhy(""); setPick(null); setErr(null); }} className={`${btn} border border-line text-ink`}>{t("cancel")}</button>
            </div>
            <p className="mb-0 mt-2 text-[12px] text-muted">{t("tcReopenNote")}</p>
          </>
        ))}

        {label(t("tcHistT"))}
        {failed ? <p className="text-sm text-bad">{t("hxLoadFailed")}</p> : !hist ? <p className="text-sm text-muted">{t("loading")}</p> : (
          <div className="relative ps-[18px] before:absolute before:bottom-1.5 before:start-[5px] before:top-1.5 before:w-0.5 before:bg-line">
            {hist.map((e, i) => (
              <div key={i} className="relative mb-2.5 text-[12.5px]">
                <span className={`absolute -start-[17px] top-[5px] h-2.5 w-2.5 rounded-full border-2 bg-paper ${TONE[e.kind]}`} />
                <b className="font-semibold">{e.kind === "started" && e.note === "back" ? t("tcH_back") : evTitle(e)}</b>
                {!!e.photos?.length && <span className="text-muted"> · {t("tcPhotosN").replace("{n}", String(e.photos.length))}</span>}
                <small className="block text-[11.5px] text-muted">{by(e.by)} · <bdi>{fmtDateTime(e.at)}</bdi></small>
                {e.note && e.note !== "back" && <small className="block text-[11.5px] text-ink"><bdi dir="auto">{e.note}</bdi></small>}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
