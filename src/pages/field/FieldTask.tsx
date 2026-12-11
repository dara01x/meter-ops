import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { iraqDay } from "@/lib/dates";
import { getFix, watchLocation, type LocState } from "@/lib/location";
import type { Task, TaskStatus } from "@/data/tasks";
import { startWork, stopWork, workedMinutes, WorkFailed, type Fix, type WorkSession } from "@/data/work";
import { PriorityDot } from "@/pages/tasks/TaskBits";
import { WorkTimes, clockOf, durText, stopwatch } from "./WorkTimes";
import { InstallForm } from "./InstallForm";
import { listTaskInstallations, type TaskInstallation } from "@/data/install";
import { usePerson } from "@/app/session";
import { flush, queueStart, queueStop } from "@/data/outbox";
import { useOutbox } from "./useOutbox";

export const FIELD_ST: Partial<Record<TaskStatus, [StringKey, string]>> = {
  assigned: ["stAssigned", "bg-[#e7f0fa] text-[#2563a8]"], in_progress: ["stInProgress", "bg-[#fbf1de] text-[#8a5f13]"], done: ["stDone", "bg-[#e5f3ea] text-[#2c8650]"],
};

// A task in the field: Start work (time + location), the running clock, Stop (break or finished), work times.

const ERR: Record<string, StringKey> = {
  notYours: "wkNotYours", notStartable: "wkNotStartable", notToday: "wkNotToday", otherOpen: "wkOtherOpen",
  alreadyStopped: "wkErr", network: "wkNeedNet", unknown: "wkErr",
};

/** Ticks every second while shown. */
function useNow() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  return now;
}

/** The dark "working now" card with the live clock. */
export function RunCard({ task, session, name, queued, onDetails, onStop }: { task: Task; session: WorkSession; name: (id: number) => string; queued?: boolean; onDetails?: () => void; onStop?: () => void }) {
  const { t } = useLanguage();
  const now = useNow();
  return (
    <div className="relative mb-3.5 overflow-hidden rounded-[18px] bg-gradient-to-br from-[#0b335c] to-navy p-3.5 text-white">
      <span className="absolute inset-x-0 bottom-0 h-[3px] bg-gradient-to-r from-transparent via-gold to-transparent" />
      <span className="flex items-center gap-2 text-[12.5px] text-[#c9d6e4]">
        <i className="h-[9px] w-[9px] rounded-full bg-[#4ade80] shadow-[0_0_0_4px_rgba(74,222,128,.25)] motion-safe:animate-pulse" />
        {t("wkWorking")} · {t("wkSince").replace("{t}", clockOf(session.started_at))}
      </span>
      <b className="my-1.5 block text-start text-[30px] font-bold tracking-wide" dir="ltr" role="timer">{stopwatch(session.started_at, now)}</b>
      {queued && <span className="mb-1 block text-[11.5px] text-gold">{t("obQueued")}</span>}
      {onDetails && <span className="block text-sm font-semibold">{task.area}</span>}
      <span className="block truncate text-[12px] text-[#c9d6e4]"><bdi>{task.code}</bdi> · <bdi>{name(task.feeder_id)}</bdi> · <bdi>{task.transformer_ids.map(name).join(", ")}</bdi> · {task.target} {t("tkMeters")}</span>
      {(onDetails || onStop) && (
        <span className="mt-3 flex gap-2">
          {onDetails && <button onClick={onDetails} className="flex-1 rounded-ctl bg-white py-3 text-sm font-semibold text-navy">{t("wkDetails")}</button>}
          {onStop && <button onClick={onStop} className="flex flex-1 items-center justify-center gap-2 rounded-ctl bg-[#c2412d] py-3 text-sm font-semibold text-white"><Icon name="stop" className="h-4 w-4" />{t("wkStop")}</button>}
        </span>
      )}
    </div>
  );
}

type Props = {
  task: Task; sessions: WorkSession[]; running: WorkSession | null; name: (id: number) => string;
  offline: boolean; askStop: boolean; onChanged: () => Promise<void>; onClose: () => void;
};

export function FieldTask({ task, sessions, running, name, offline, askStop, onChanged, onClose }: Props) {
  const { t } = useLanguage();
  const here = running?.task_id === task.id ? running : null;
  const elsewhere = running && !here;
  const startable = (task.status === "assigned" || task.status === "in_progress") && !running;
  const notYet = task.task_date > iraqDay(0);
  const [loc, setLoc] = useState<LocState>("finding");
  const fix = useRef<{ at: number; fix: Fix } | null>(null);
  const [busy, setBusy] = useState<"" | "finding" | "saving">("");
  const [noFix, setNoFix] = useState(false);
  const [sheet, setSheet] = useState(askStop && !!here);
  const [err, setErr] = useState<StringKey | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const me = usePerson();
  const ob = useOutbox(me.id);
  const base = { userId: me.id, taskId: task.id, taskCode: task.code, taskArea: task.area };
  const [form, setForm] = useState(false);
  const [recs, setRecs] = useState<TaskInstallation[] | null>(null);
  const pendingMeters = ob.items.filter((i) => i.kind === "meter" && i.taskId === task.id);
  const doneCount = (recs?.length ?? 0) + pendingMeters.length;
  const loadRecs = () => { if (navigator.onLine) listTaskInstallations(task.id).then(setRecs).catch(() => {}); };
  useEffect(loadRecs, [task.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(loadRecs, [ob.sentTick]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  // Follow the location only while the task can be started or stopped.
  const wantLoc = (startable && !notYet) || !!here;
  useEffect(() => {
    if (!wantLoc) return;
    return watchLocation((state, f) => {
      setLoc(state);
      if (f) { fix.current = { at: Date.now(), fix: f }; setAccuracy(Math.round(f.acc)); }
    });
  }, [wantLoc]);

  /** The latest location if it is fresh, else ask once (up to the time limit). */
  async function currentFix(waitMs: number): Promise<Fix | null> {
    if (fix.current && Date.now() - fix.current.at < 60_000) return fix.current.fix;
    if (loc === "denied") return null;
    setBusy("finding");
    return getFix(waitMs);
  }
  const fail = (e: unknown) => setErr(e instanceof WorkFailed ? ERR[e.kind] : "wkErr");

  async function start(withoutLocation = false) {
    setErr(null);
    const f = withoutLocation ? null : await currentFix(20_000);
    if (!f && !withoutLocation) { setBusy(""); setNoFix(true); return; }
    setNoFix(false); setBusy("saving");
    // Offline, or something already waits in the outbox (it must arrive first): keep it on the phone and send it by itself.
    const id = crypto.randomUUID();
    try {
      if (!navigator.onLine || ob.waiting > 0) { await queueStart(base, id, f); void flush(me.id); }
      else {
        try { await startWork(task.id, f, id); }
        catch (e) { if (e instanceof WorkFailed && e.kind === "network") { await queueStart(base, id, f); void flush(me.id); } else throw e; }
      }
      await onChanged();
    } catch (e) { fail(e); } finally { setBusy(""); }
  }
  async function stop(kind: "break" | "finish") {
    if (!here) return;
    setErr(null);
    const f = await currentFix(12_000);
    setBusy("saving");
    try {
      if (!navigator.onLine || ob.waiting > 0) { await queueStop(base, here.id, kind, f); void flush(me.id); }
      else {
        try { await stopWork(here.id, kind, f); }
        catch (e) { if (e instanceof WorkFailed && e.kind === "network") { await queueStop(base, here.id, kind, f); void flush(me.id); } else throw e; }
      }
      setSheet(false); await onChanged();
    } catch (e) { setSheet(false); fail(e); } finally { setBusy(""); }
  }

  const st = FIELD_ST[task.status];
  const locCard = (() => {
    const [title, sub, tone, icon]: [StringKey, string, string, "pin" | "alert"] =
      loc === "ready" ? ["wkLocReady", accuracy != null ? t("wkLocAcc").replace("{m}", String(accuracy)) : "", "bg-[#e5f3ea] text-[#2c8650]", "pin"]
      : loc === "finding" ? ["wkLocFinding", t("wkLocFindingSub"), "bg-[#fbf1de] text-[#8a5f13]", "pin"]
      : loc === "denied" ? ["wkLocDenied", t("wkLocDeniedSub"), "bg-[#fbe9e3] text-[#a4402c]", "alert"]
      : ["wkLocNone", t("wkLocNoneSub"), "bg-[#fbe9e3] text-[#a4402c]", "alert"];
    return (
      <div className="flex items-center gap-2.5 rounded-tile border border-line bg-paper p-3 text-[12.5px]" role="status">
        <span className={`grid h-[34px] w-[34px] flex-none place-items-center rounded-[10px] ${tone}`}><Icon name={icon} className="h-[18px] w-[18px]" /></span>
        <span className="min-w-0"><b className="block text-[13.5px]">{t(title)}</b>{sub && <span className="text-muted">{sub}</span>}</span>
      </div>
    );
  })();
  const primary = "flex w-full items-center justify-center gap-2 rounded-ctl py-3.5 text-[15px] font-semibold disabled:opacity-60";

  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={task.code}>
      <div className="absolute inset-0 hidden bg-navy-900/35 md:block" onClick={onClose} />
      <div className="absolute inset-0 flex flex-col bg-paper-2 md:inset-y-0 md:start-auto md:end-0 md:w-[440px]">
        <div className="flex flex-none items-center gap-2.5 border-b border-line bg-paper p-3.5" style={{ paddingTop: "max(14px, env(safe-area-inset-top))" }}>
          <button onClick={onClose} aria-label={t("fdBack")} className="grid h-[34px] w-[34px] flex-none place-items-center rounded-full bg-[#e1e7ef]"><Icon name="arrow" className="h-4 w-4 -scale-x-100 rtl:scale-x-100" /></button>
          <span className="min-w-0 flex-1"><b className="block truncate text-base"><bdi>{task.code}</bdi> · {task.area}</b>{st && <span className="text-[12.5px] text-muted">{here ? t("wkWorking") : t(st[0])}</span>}</span>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3 [&>*]:shrink-0">
          {offline && (here || startable) && <p className="m-0 rounded-tile bg-[#3a2a0e] px-3 py-2.5 text-[12.5px] text-[#f6e2bb]">{t("fdOfflineKeep")}</p>}
          {here ? <RunCard task={task} session={here} name={name} queued={ob.items.some((i) => i.kind === "start" && i.state === "wait" && i.start?.sessionId === here.id)} />
            : task.status === "done" ? (
              <div className="rounded-[18px] border border-line bg-paper px-4 py-5 text-center">
                <span className="mx-auto mb-2.5 grid h-[56px] w-[56px] place-items-center rounded-[18px] bg-[#e5f3ea] text-[#2c8650]"><Icon name="check" className="h-7 w-7" /></span>
                <b className="block text-base">{t("wkDone")}</b>
                <p className="mb-0 mt-1 text-[13px] text-muted">{t("wkDoneSub").replace("{d}", durText(t, workedMinutes(sessions)))}</p>
              </div>
            ) : startable && !notYet ? locCard : null}
          {here && (
            <button onClick={() => setForm(true)} className="flex w-full items-center justify-center gap-2.5 rounded-[18px] bg-gold py-4 text-base font-bold text-navy shadow-[0_10px_22px_-10px_rgba(212,152,54,.8)]"><Icon name="plus" className="h-[22px] w-[22px]" />{t("ifAdd")}</button>
          )}
          {(here || (recs?.length ?? 0) > 0 || pendingMeters.length > 0) && (
            <div className="rounded-tile border border-line bg-paper p-3.5">
              <div className="mb-2 flex items-baseline justify-between text-[12.5px]"><span>{t("ifProgress")}</span><b className="text-[15px]" dir="ltr">{doneCount} / {task.target}</b></div>
              <div className="mb-3 h-2 overflow-hidden rounded-full bg-paper-3"><i className="block h-full rounded-full bg-gradient-to-r from-gold to-gold-hover" style={{ width: `${Math.min(100, (doneCount / task.target) * 100)}%` }} /></div>
              <span className="mb-1.5 block text-[12.5px] font-bold text-muted">{t("ifRecords")}</span>
              {doneCount === 0 ? <p className="m-0 text-[13px] text-muted">{t("ifNone")}</p> : null}
              {pendingMeters.map((i) => (
                <div key={i.id} className={`mb-1.5 rounded-xl border px-3 py-2 ${i.state === "bad" ? "border-bad/30 bg-bad/5" : "border-line"}`}>
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1"><b className="block truncate text-[13.5px]"><bdi>{i.meter?.customerLabel || i.meter?.account || "—"}</bdi></b><small className="text-[11.5px] text-muted"><bdi dir="ltr">{i.meter?.newSerial}</bdi></small></span>
                    <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${i.state === "bad" ? "bg-bad/10 text-bad" : "bg-gold-100 text-gold-700"}`}>{t(i.state === "bad" ? "obStBad" : "obStWait")}</span>
                  </div>
                </div>
              ))}
              {(recs ?? []).map((r) => (
                <div key={r.id} className={`mb-1.5 rounded-xl border px-3 py-2 ${r.status === "returned" ? "border-bad/30 bg-bad/5" : "border-line"}`}>
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1"><b className="block truncate text-[13.5px]"><bdi>{r.customer_name || r.customer_account || "—"}</bdi></b><small className="text-[11.5px] text-muted"><bdi dir="ltr">{r.new_serial}</bdi></small></span>
                    <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${r.status === "approved" ? "bg-ok/10 text-ok" : r.status === "returned" ? "bg-bad/10 text-bad" : "bg-gold-100 text-gold-700"}`}>{t(r.status === "approved" ? "ifApproved" : r.status === "returned" ? "ifReturned" : "ifPending")}</span>
                  </div>
                  {r.status === "returned" && r.review_note && <p className="m-0 mt-1 text-[12px] text-bad">{r.review_note}</p>}
                </div>
              ))}
            </div>
          )}
          {elsewhere && <p className="m-0 rounded-tile border border-[#ecd3a5] bg-gold-50 px-3 py-2.5 text-[13px]">{t("wkOtherOpen")}</p>}
          {err && <p className="m-0 rounded-tile border border-[#f0c4b8] bg-[#fbe9e3] px-3 py-2.5 text-[13px] text-[#a4402c]" role="alert">{t(err)}</p>}
          <div className="rounded-tile border border-line bg-paper p-3.5">
            <div className="grid grid-cols-2 gap-2">
              {[[t("tkArea"), task.area], [t("tkFeeder"), <bdi key="f">{name(task.feeder_id)}</bdi>], [t("tkTarget"), `${task.target} ${t("tkMeters")}`], [t("tkPriority"), <PriorityDot key="p" p={task.priority} />]].map(([k, v], i) => (
                <div key={i} className="rounded-ctl bg-paper-2 px-3 py-2.5"><span className="block text-[12px] text-muted">{k}</span><b className="text-[14.5px]">{v}</b></div>
              ))}
            </div>
            <span className="mb-2 mt-3 block text-[12.5px] font-bold text-muted">{t("tkTrs")}</span>
            <div className="flex flex-wrap gap-1.5">{task.transformer_ids.map((id) => <span key={id} className="rounded-full bg-[#fbf1de] px-2.5 py-0.5 text-[12.5px] font-semibold text-[#8a5f13]"><bdi>{name(id)}</bdi></span>)}</div>
          </div>
          {task.notes && (
            <div className="rounded-tile border border-line bg-paper p-3.5">
              <span className="mb-2 block text-[12.5px] font-bold text-muted">{t("fdNote")}</span>
              <p className="m-0 rounded-ctl border border-[#ecd3a5] bg-gold-50 px-3 py-2.5 text-[13.5px]">{task.notes}</p>
            </div>
          )}
          <WorkTimes sessions={sessions} />
        </div>

        {(here || (startable && task.status !== "done")) && (
          <div className="flex-none border-t border-line bg-paper px-3.5 pb-4 pt-3" style={{ paddingBottom: "max(16px, env(safe-area-inset-bottom))" }}>
            {here ? (
              <button onClick={() => setSheet(true)} disabled={!!busy} className={`${primary} bg-[#c2412d] text-white`}><Icon name="stop" className="h-[17px] w-[17px]" />{busy ? t(busy === "finding" ? "wkFinding" : "wkSaving") : t("wkStop")}</button>
            ) : notYet ? (
              <>
                <button disabled className={`${primary} bg-gold text-navy opacity-55`}><Icon name="play" className="h-[17px] w-[17px]" />{t("fdStart")}</button>
                <p className="mb-0 mt-2 text-center text-[12px] text-muted">{t("wkNotYet")}</p>
              </>
            ) : noFix ? (
              <>
                <p className="mb-2 mt-0 text-center text-[13px] font-semibold text-[#a4402c]">{t("wkNoFix")}</p>
                <div className="flex gap-2">
                  <button onClick={() => void start(true)} disabled={!!busy} className="flex-1 rounded-ctl bg-gold py-3 text-sm font-semibold text-navy disabled:opacity-60">{t("wkStartNoLoc")}</button>
                  <button onClick={() => void start()} disabled={!!busy} className="flex-1 rounded-ctl border border-line bg-paper py-3 text-sm font-semibold disabled:opacity-60">{t("wkTryAgain")}</button>
                </div>
              </>
            ) : (
              <>
                <button onClick={() => (loc === "denied" || loc === "none" ? setNoFix(true) : void start())} disabled={!!busy}
                  className={`${primary} bg-gold text-navy`}>
                  <Icon name="play" className="h-[17px] w-[17px]" />{busy ? t(busy === "finding" ? "wkFinding" : "wkSaving") : t(task.status === "in_progress" ? "wkContinue" : "fdStart")}
                </button>
                <p className="mb-0 mt-2 text-center text-[12px] text-muted">{t("wkStartHint")}</p>
              </>
            )}
          </div>
        )}

        {form && here && <InstallForm task={task} userId={me.id} onClose={() => { setForm(false); loadRecs(); }} onSent={loadRecs} />}

        {sheet && here && (
          <>
            <div className="absolute inset-0 z-10 bg-navy-900/40" onClick={() => !busy && setSheet(false)} />
            <div className="absolute inset-x-0 bottom-0 z-20 rounded-t-[24px] bg-paper px-4 pb-5 pt-2 shadow-[0_-10px_30px_rgba(3,20,42,.25)] md:inset-x-3 md:bottom-3 md:rounded-[24px]"
              role="dialog" aria-label={t("wkStopTitle")} style={{ paddingBottom: "max(20px, env(safe-area-inset-bottom))" }}>
              <span className="mx-auto mb-3 mt-1 block h-1 w-10 rounded bg-line" />
              <b className="block text-base">{t("wkStopTitle")}</b>
              <p className="mb-3 mt-1 text-[12.5px] text-muted">{t("wkStartHint")}</p>
              {([["break", "pause", "bg-[#fbf1de] text-[#8a5f13]", "wkBreak", "wkBreakSub"], ["finish", "flag", "bg-[#e5f3ea] text-[#2c8650]", "wkFinish", "wkFinishSub"]] as const).map(([k, ic, tone, a, b]) => (
                <button key={k} onClick={() => void stop(k)} disabled={!!busy}
                  className="mb-2 flex w-full items-center gap-3 rounded-tile border border-line bg-paper p-3 text-start disabled:opacity-60">
                  <span className={`grid h-[42px] w-[42px] flex-none place-items-center rounded-[12px] ${tone}`}><Icon name={ic} className="h-[21px] w-[21px]" /></span>
                  <span><b className="block text-[14.5px]">{t(a)}</b><span className="text-[12.5px] text-muted">{t(b)}</span></span>
                </button>
              ))}
              {busy && <p className="m-0 text-center text-[12.5px] text-muted">{t(busy === "finding" ? "wkFinding" : "wkSaving")}</p>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
