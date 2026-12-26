import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Avatar } from "@/components/layout/Avatar";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { dayLabel, fmtDateTime, iraqDay } from "@/lib/dates";
import { personNames } from "@/data/lists";
import { assignTask, cancelTask, listTasks, saveTask, taskHistory, taskIdByCode, type Option, type Priority, type Progress, type Supervisor, type Task, type TaskEvent } from "@/data/tasks";
import { Count, CountBar, PriorityPill, StatusPill } from "./TaskBits";
import type { WorkSession } from "@/data/work";
import { WorkTimes } from "@/pages/field/WorkTimes";

type Props = {
  task: Task | null; startEditing: boolean; canEdit: boolean;
  feeders: Option[]; transformers: Option[]; names: Map<number, string>;
  supervisorName?: string; teamName?: string; onAssign?: () => void; sessions?: WorkSession[]; progress?: Progress;
  /** New task only: the supervisors to give it to (client edit 2026-12-21). */
  supervisors?: Supervisor[];
  onClose: () => void; onDone: (msg: string) => void;
};

const PR: Priority[] = ["normal", "high", "urgent"];
const PR_KEY: Record<Priority, StringKey> = { normal: "prNormal", high: "prHigh", urgent: "prUrgent" };
const PR_ON: Record<Priority, string> = { normal: "border-navy bg-navy text-white", high: "border-[#e2c58f] bg-[#fbf1de] text-[#8a5f13]", urgent: "border-[#f0c4b8] bg-[#fbe9e3] text-[#a4402c]" };
const toDigits = (s: string) => s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));

// One panel for a task: new, details, edit. Computer: a side panel. Phone: a full screen with the button pinned at the foot.
export function TaskPanel({ task, startEditing, canEdit, feeders, transformers, names, supervisorName, teamName, onAssign, sessions = [], progress, supervisors = [], onClose, onDone }: Props) {
  const { lang, t } = useLanguage();
  const [editing, setEditing] = useState(startEditing || !task);
  const [day, setDay] = useState(task?.task_date ?? iraqDay(1));
  const [area, setArea] = useState(task?.area ?? "");
  const [feeder, setFeeder] = useState<number | "">(task?.feeder_id ?? "");
  const [trs, setTrs] = useState<number[]>(task?.transformer_ids ?? []);
  const [target, setTarget] = useState(String(task?.target ?? 20));
  const [priority, setPriority] = useState<Priority>(task?.priority ?? "normal");
  const [notes, setNotes] = useState(task?.notes ?? "");
  const [who, setWho] = useState(""); // new task: the supervisor to give it to ("" = later)
  const [load, setLoad] = useState<Record<string, number>>({}); // tasks each supervisor already has on the chosen day
  useEffect(() => {
    if (task || !supervisors.length) return;
    let live = true;
    listTasks(day, day).then((xs) => {
      if (!live) return;
      const m: Record<string, number> = {};
      for (const x of xs) if (x.supervisor_id && x.status !== "cancelled") m[x.supervisor_id] = (m[x.supervisor_id] ?? 0) + 1;
      setLoad(m);
    }).catch(() => {});
    return () => { live = false; };
  }, [task, day, supervisors.length]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const [hist, setHist] = useState<TaskEvent[] | null>(null);
  const [people, setPeople] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!task) return;
    taskHistory(task.id).then(async (h) => { setHist(h); setPeople(await personNames(h.map((e) => e.changed_by ?? ""))); }).catch(() => setHist([]));
  }, [task]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const onFeeder = transformers.filter((x) => x.feeder_id === feeder);
  // Supervisors grouped by team (teams in order, people by name; those without a team last).
  const teamGroups: [string, Supervisor[]][] = [...supervisors.reduce((m, x) => m.set(x.team ?? "", [...(m.get(x.team ?? "") ?? []), x]), new Map<string, Supervisor[]>())]
    .sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)));
  const extra = transformers.filter((x) => trs.includes(x.id) && x.feeder_id !== feeder); // kept if the task already had them
  const nameOf = (id: number | null) => (id == null ? "—" : names.get(id) ?? "—");
  const dayText = (ymd: string) => {
    const pre = ymd === iraqDay(0) ? t("tkToday") : ymd === iraqDay(1) ? t("tkTomorrow") : "";
    return `${pre ? pre + " · " : ""}${dayLabel(lang, ymd)}`;
  };
  const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Baghdad" }).replace(",", "");
  const prName = (p: string | null) => (p && p in PR_KEY ? t(PR_KEY[p as Priority]) : p ?? "");
  const fill = (k: StringKey, a: string | null, b: string | null) => t(k).replace("{a}", a ?? "—").replace("{b}", b ?? "—");
  const line = (e: TaskEvent) => {
    if (e.action === "create") return t("thCreate");
    if (e.action === "cancel") return fill("thCancel", null, e.new_value);
    if (e.action === "add_transformer") return fill("thAddTr", null, e.new_value);
    if (e.action === "remove_transformer") return fill("thRemoveTr", e.old_value, null);
    if (e.action === "assign") return fill(e.old_value ? "thReassign" : "thAssign", e.old_value, e.new_value);
    if (e.action === "unassign") return fill("thUnassign", e.old_value, null);
    if (e.action === "start") return t("thStart");
    if (e.action === "stop") return t("thStop");
    if (e.action === "finish") return t("thFinish");
    const k: Record<string, StringKey> = { date: "thDate", area: "thArea", feeder: "thFeeder", target: "thTarget", priority: "thPriority", notes: "thNotes" };
    if (e.field === "priority") return fill("thPriority", prName(e.old_value), prName(e.new_value));
    return fill(k[e.field ?? "notes"] ?? "thNotes", e.old_value, e.new_value);
  };

  async function save() {
    setErr(null);
    const n = Number(toDigits(target).replace(/[^\d]/g, ""));
    if (!area.trim()) return setErr(t("tkErrArea"));
    if (feeder === "") return setErr(t("tkErrFeeder"));
    if (!trs.length) return setErr(t("tkErrTrs"));
    if (!Number.isInteger(n) || n < 1 || n > 5000) return setErr(t("tkErrTarget"));
    setBusy(true);
    try {
      const code = await saveTask({ id: task?.id ?? null, task_date: day, area, feeder_id: feeder, target: n, priority, notes, transformer_ids: trs });
      if (!task && who) {
        // Give the new task to the chosen supervisor right away (the team follows him).
        const p = supervisors.find((x) => x.id === who)?.full_name ?? "";
        try { await assignTask(await taskIdByCode(code), who); onDone(t("tkSavedAssigned").replace("{code}", code).replace("{p}", p)); }
        catch { onDone(t("tkSavedNoAssign").replace("{code}", code)); }
        return;
      }
      onDone(t("tkSaved").replace("{code}", code));
    } catch (e) {
      setErr((e as { message?: string }).message?.includes("cancelled") ? t("tkErrCancelled") : t("saveFailed"));
    } finally { setBusy(false); }
  }
  async function cancel() {
    if (!task) return;
    if (!reason.trim()) return setErr(t("tkErrReason"));
    setBusy(true);
    try { await cancelTask(task.id, reason); onDone(t("tkCancelled")); } catch { setErr(t("saveFailed")); } finally { setBusy(false); }
  }

  const card = "rounded-tile border border-line bg-paper p-3.5";
  const lab = "mb-1.5 block text-[12.5px] font-bold text-muted";
  const box = "w-full rounded-ctl border border-line bg-paper-2 px-3 py-2.5 text-sm outline-none focus:border-navy-600 focus:bg-paper";
  const Step = ({ n, k }: { n: number; k: StringKey }) => (
    <h4 className="mb-3 flex items-center gap-2 text-sm font-bold"><span className="grid h-[22px] w-[22px] place-items-center rounded-full bg-navy text-xs text-white">{n}</span>{t(k)}</h4>
  );
  const title = !task ? t("newTask") : task.code;

  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 hidden bg-navy-900/35 md:block" onClick={onClose} />
      <div className="absolute inset-0 flex flex-col bg-paper-2 md:inset-y-0 md:start-auto md:end-0 md:w-[470px] md:shadow-[0_0_40px_-12px_rgba(3,20,42,.45)]">
        <div className="flex flex-none items-center gap-3 border-b border-line bg-paper px-3.5 py-3 md:px-[18px] md:py-4" style={{ paddingTop: "max(12px, env(safe-area-inset-top))" }}>
          <span className="hidden h-11 w-11 flex-none place-items-center rounded-[13px] bg-[#e7f0fa] text-[#2563a8] md:grid"><Icon name={task ? "tasks" : "plus"} className="h-[22px] w-[22px]" /></span>
          <div className="min-w-0 flex-1">
            <b className="block text-base md:text-[17px]"><bdi>{title}</bdi></b>
            {task && <small className="block truncate text-[12.5px] text-muted">{task.area}</small>}
          </div>
          <button onClick={onClose} aria-label={t("cancel")} className="order-first grid h-[34px] w-[34px] flex-none place-items-center rounded-full bg-[#e1e7ef] md:order-none md:rounded-[10px] md:border md:border-line md:bg-paper">
            <Icon name="x" className="h-[15px] w-[15px]" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3 md:p-4">
          {editing ? (
            <>
              <div className={card}>
                <Step n={1} k="fWhen" />
                <label className={lab} htmlFor="tk-day">{t("tkDay")}</label>
                <input id="tk-day" type="date" dir="ltr" value={day} min={task ? undefined : iraqDay(0)} onChange={(e) => setDay(e.target.value)} className={box} />
                <div className="mt-1.5 flex gap-1.5">
                  {[0, 1].map((d) => (
                    <button key={d} type="button" onClick={() => setDay(iraqDay(d))} aria-pressed={day === iraqDay(d)}
                      className={`rounded-full border px-2.5 py-1 text-[12.5px] ${day === iraqDay(d) ? "border-navy bg-navy text-white" : "border-line bg-paper"}`}>
                      {t(d ? "tkTomorrow" : "tkToday")}
                    </button>
                  ))}
                  <span className="ms-auto self-center text-[12px] text-muted">{dayLabel(lang, day)}</span>
                </div>
              </div>

              <div className={card}>
                <Step n={2} k="fWhere" />
                <label className={lab} htmlFor="tk-area">{t("tkArea")}</label>
                <input id="tk-area" value={area} maxLength={120} placeholder={t("tkAreaPh")} onChange={(e) => setArea(e.target.value)} className={`${box} mb-3`} />
                <div className="mb-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  <div>
                    <label className={lab} htmlFor="tk-feeder">{t("tkFeeder")}</label>
                    <select id="tk-feeder" dir="ltr" value={feeder} onChange={(e) => { const v = e.target.value === "" ? "" : Number(e.target.value); setFeeder(v); setTrs([]); }} className={box}>
                      <option value="">{t("tkPickFeeder")}</option>
                      {feeders.map((f) => <option key={f.id} value={f.id}>{f.value}</option>)}
                      {task && !feeders.some((f) => f.id === task.feeder_id) && <option value={task.feeder_id}>{nameOf(task.feeder_id)}</option>}
                    </select>
                  </div>
                  <div>
                    <span className={lab}>{t("tkSubstation")}</span>
                    <div className="flex items-center justify-between gap-2 rounded-ctl bg-paper-2 px-3 py-2.5 text-[13px]">—<span className="text-[12px] text-muted">{t("tkSubNote")}</span></div>
                  </div>
                </div>
                {feeder !== "" && (
                  <>
                    <span className={lab}>{t("tkTrs")}</span>
                    {onFeeder.length + extra.length === 0 ? <p className="m-0 rounded-ctl bg-paper-2 px-3 py-2.5 text-[13px] text-muted">{t("tkNoTrs")}</p> : (
                      <div className="grid grid-cols-2 gap-1.5">
                        {[...onFeeder, ...extra].map((x) => {
                          const on = trs.includes(x.id);
                          return (
                            <button key={x.id} type="button" aria-pressed={on} onClick={() => setTrs((a) => on ? a.filter((y) => y !== x.id) : [...a, x.id])}
                              className={`flex items-center gap-2 rounded-ctl border px-2.5 py-2.5 text-start text-[13.5px] ${on ? "border-[#e2c58f] bg-[#fbf6ec] font-semibold" : "border-line bg-paper"}`}>
                              <span className={`grid h-[18px] w-[18px] flex-none place-items-center rounded-[6px] border-[1.5px] ${on ? "border-gold bg-gold text-white" : "border-[#b6c3d1]"}`}>
                                {on && <Icon name="check" className="h-3 w-3" />}
                              </span>
                              <bdi className="truncate">{x.value}</bdi>
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <p className="mb-0 mt-1.5 text-[12px] text-muted">{t("tkTrsHint")}</p>
                  </>
                )}
              </div>

              <div className={card}>
                <Step n={3} k="fWhat" />
                <span className={lab}>{t("tkType")}</span>
                <div className="mb-3 flex items-center gap-2 rounded-ctl bg-paper-2 px-3 py-2.5 text-sm font-semibold"><span className="text-[#2563a8]"><Icon name="meters" className="h-[18px] w-[18px]" /></span>{t("tkTypeInstall")}</div>
                <label className={lab} htmlFor="tk-target">{t("tkTargetL")}</label>
                <div className="flex items-center gap-1.5">
                  <button type="button" aria-label="−" onClick={() => setTarget((v) => String(Math.max(1, (Number(v) || 0) - 5)))} className="h-10 w-10 flex-none rounded-ctl border border-line bg-paper text-lg">−</button>
                  <input id="tk-target" inputMode="numeric" dir="ltr" value={target} onChange={(e) => setTarget(toDigits(e.target.value).replace(/[^\d]/g, "").slice(0, 4))} className={`${box} text-center text-[17px] font-bold`} />
                  <button type="button" aria-label="+" onClick={() => setTarget((v) => String(Math.min(5000, (Number(v) || 0) + 5)))} className="h-10 w-10 flex-none rounded-ctl border border-line bg-paper text-lg">+</button>
                </div>
                <p className="mb-3 mt-1.5 text-[12px] text-muted">{t("tkTargetHint")}</p>
                <span className={lab}>{t("tkPriority")}</span>
                <div className="mb-3 grid grid-cols-3 gap-1.5">
                  {PR.map((p) => (
                    <button key={p} type="button" aria-pressed={priority === p} onClick={() => setPriority(p)}
                      className={`rounded-ctl border px-1.5 py-2.5 text-[13.5px] ${priority === p ? `${PR_ON[p]} font-semibold` : "border-line bg-paper"}`}>{t(PR_KEY[p])}</button>
                  ))}
                </div>
                <label className={lab} htmlFor="tk-notes">{t("tkNotes")}</label>
                <textarea id="tk-notes" rows={3} maxLength={500} value={notes} placeholder={t("tkNotesPh")} onChange={(e) => setNotes(e.target.value)} className={`${box} resize-y`} />
              </div>
              {!task && (
                <div className={card}>
                  <Step n={4} k="fWho" />
                  <label className={lab} htmlFor="tk-who">{t("tkWhoL")}</label>
                  <select id="tk-who" value={who} onChange={(e) => setWho(e.target.value)} className={box}>
                    <option value="">{t("tkWhoNone")}</option>
                    {teamGroups.map(([team, xs]) => (
                      <optgroup key={team || "-"} label={team || t("tkNoTeam")}>
                        {xs.map((x) => <option key={x.id} value={x.id}>{x.full_name} · {t("tkWhoLoad").replace("{n}", String(load[x.id] ?? 0))}</option>)}
                      </optgroup>
                    ))}
                  </select>
                  <p className="mb-0 mt-1.5 text-[12px] text-muted">{t("tkWhoHint")}</p>
                </div>
              )}
            </>
          ) : task && (
            <>
              {progress && (
                <div className={card}>
                  <div className="mb-2 flex items-baseline justify-between gap-2"><b className="text-[13px] text-muted">{t("ifProgress")}</b><Count n={progress.installed} of={task.target} className="text-[22px]" /></div>
                  <CountBar n={progress.installed} of={task.target} className="h-2.5" />
                  {progress.last && <p className="mb-0 mt-2 text-[12.5px] text-muted">{t("tkLastSent")} <bdi dir="ltr">{fmtDateTime(progress.last)}</bdi></p>}
                </div>
              )}
              <div className={card}>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    [t("tkDay"), dayText(task.task_date)], [t("tkArea"), task.area],
                    [t("tkFeeder"), <bdi key="f">{nameOf(task.feeder_id)}</bdi>], [t("tkTarget"), `${task.target} ${t("tkMeters")}`],
                    [t("tkType"), t("tkTypeInstall")], [t("tkPriority"), <PriorityPill key="p" p={task.priority} />],
                  ].map(([k, v], i) => (
                    <div key={i} className="rounded-ctl bg-paper-2 px-3 py-2.5"><span className="block text-[12px] text-muted">{k}</span><b className="text-[14.5px]">{v}</b></div>
                  ))}
                </div>
                <span className={`${lab} mt-3`}>{t("tkTrs")}</span>
                <div className="flex flex-wrap gap-1.5">{task.transformer_ids.map((id) => <span key={id} className="rounded-full bg-[#fbf1de] px-2.5 py-0.5 text-xs font-semibold text-[#8a5f13]"><bdi>{nameOf(id)}</bdi></span>)}</div>
                {task.notes && <p className="mb-0 mt-3 rounded-ctl bg-paper-2 px-3 py-2.5 text-[13.5px]">{task.notes}</p>}
                <div className="mt-3 flex flex-wrap items-center gap-2"><StatusPill s={task.status} />{task.cancel_reason && <span className="text-[12.5px] text-muted">{t("tkCancelledWhy").replace("{r}", task.cancel_reason)}</span>}</div>
              </div>
              <div className={card}>
                <span className={lab}>{t("tkWho")}</span>
                {task.supervisor_id ? (
                  <div className="flex items-center gap-2.5">
                    <Avatar text={supervisorName || "—"} size={34} />
                    <span className="min-w-0 flex-1"><b className="block truncate text-sm">{supervisorName || "—"}</b><small className="text-[12px] text-muted"><bdi>{teamName || "—"}</bdi></small></span>
                    {canEdit && onAssign && (task.status === "assigned") && <button onClick={onAssign} className="rounded-[10px] border border-line px-3 py-1.5 text-[12.5px] font-semibold">{t("tkChange")}</button>}
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5">
                    <i className="h-[34px] w-[34px] flex-none rounded-full border-[1.5px] border-dashed border-[#b6c3d1]" />
                    <span className="flex-1 text-[13px] text-muted">{t("notAssigned")}</span>
                    {canEdit && onAssign && task.status === "waiting" && <button onClick={onAssign} className="rounded-[10px] bg-navy px-3 py-1.5 text-[12.5px] font-semibold text-white">{t("assignLink")}</button>}
                  </div>
                )}
              </div>
              <WorkTimes sessions={sessions} />
              <div className={card}>
                <span className={lab}>{t("history")}</span>
                {hist === null ? <p className="m-0 text-[13px] text-muted">{t("loading")}</p> : (
                  <ol className="m-0 flex list-none flex-col p-0">
                    {hist.map((e) => (
                      <li key={e.id} className="border-t border-line py-2 text-[13px] first:border-t-0 first:pt-0">
                        <b className="font-semibold">{line(e)}</b>
                        <span className="block text-[11.5px] text-muted">{e.changed_by && <>{t("by")} <bdi>{people[e.changed_by] ?? "—"}</bdi> · </>}<bdi dir="ltr">{when(e.created_at)}</bdi></span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
              {canEdit && (task.status === "waiting" || task.status === "assigned") && (
                cancelling ? (
                  <div className={card}>
                    <label className={lab} htmlFor="tk-reason">{t("tkCancelReason")}</label>
                    <input id="tk-reason" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} className={`${box} mb-2.5`} />
                    <div className="flex gap-2">
                      <button onClick={cancel} disabled={busy} className="flex-1 rounded-ctl border border-[#f0c4b8] bg-[#fbe9e3] py-2.5 text-sm font-semibold text-[#a4402c]">{t("tkCancelConfirm")}</button>
                      <button onClick={() => setCancelling(false)} className="flex-1 rounded-ctl border border-line bg-paper py-2.5 text-sm font-semibold">{t("cancel")}</button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <button onClick={() => setCancelling(true)} className="w-full rounded-tile border border-[#f0c4b8] bg-[#fbe9e3] py-3 text-sm font-semibold text-[#a4402c]">{t("tkCancelTask")}</button>
                    <p className="mt-1.5 text-center text-[12px] text-muted">{t("tkCancelNote")}</p>
                  </div>
                )
              )}
            </>
          )}
          {err && <p role="alert" className="m-0 rounded-ctl border border-[#f0c4b8] bg-[#fbe9e3] px-3 py-2 text-[13px] text-[#a4402c]">{err}</p>}
        </div>

        {(editing || (canEdit && task?.status !== "cancelled")) && (
          <div className="flex flex-none gap-2.5 border-t border-line bg-paper px-3.5 pb-4 pt-3 md:px-4">
            {editing ? (
              <>
                <button onClick={save} disabled={busy} className="transition-soft flex-1 rounded-ctl bg-navy py-3 text-sm font-semibold text-white hover:bg-navy-700 disabled:opacity-60">{t("tkSave")}</button>
                <button onClick={() => (task ? setEditing(false) : onClose())} className="hidden flex-1 rounded-ctl border border-line bg-paper py-3 text-sm font-semibold md:block">{t("cancel")}</button>
              </>
            ) : (
              <button onClick={() => setEditing(true)} className="transition-soft flex-1 rounded-ctl bg-navy py-3 text-sm font-semibold text-white hover:bg-navy-700">{t("tkEdit")}</button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
