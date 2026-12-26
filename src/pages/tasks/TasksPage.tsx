import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSavedState } from "@/lib/useSavedState";
import { Icon } from "@/components/ui/Icon";
import { Avatar } from "@/components/layout/Avatar";
import { useHeaderAction } from "@/components/layout/HeaderAction";
import { usePerson } from "@/app/session";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { countText } from "@/i18n/plural";
import { dayLabel, iraqDay } from "@/lib/dates";
import { personNames } from "@/data/lists";
import { isCounted, listNetworkOptions, listSupervisors, listTasks, sumProgress, taskProgress, type Option, type Progress, type Supervisor, type Task, type TaskStatus } from "@/data/tasks";
import { Toast } from "@/pages/users/Toast";
import { Count, CountBar, PriorityDot, PriorityPill, STATUS_COLOR, StatusPill } from "./TaskBits";
import { listSessions, workedMinutes, type WorkSession } from "@/data/work";
import { clockOf, durText } from "@/pages/field/WorkTimes";
import { TaskPanel } from "./TaskPanel";
import { AssignPanel } from "./AssignPanel";

type View = "list" | "board" | "teams";
type Range = "week" | "today" | "tomorrow";
const BOARD: TaskStatus[] = ["waiting", "assigned", "in_progress", "done"];
const ST_KEY: Record<TaskStatus, StringKey> = { waiting: "stWaiting", assigned: "stAssigned", in_progress: "stInProgress", done: "stDone", cancelled: "stCancelled" };
const ST_SHORT: Record<TaskStatus, StringKey> = { waiting: "stShortWaiting", assigned: "stAssigned", in_progress: "stShortProgress", done: "stDone", cancelled: "stCancelled" };
const fold = (s: string) => s.toLowerCase().replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ").trim();
const addDays = (ymd: string, n: number) => { const d = new Date(`${ymd}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const VIEW_ICON = { list: "records", board: "board", teams: "teams" } as const;

// The planner's tasks: a list (this week / today / tomorrow), a board of one day by status, and the teams of one day.
export function TasksPage() {
  const { lang, t } = useLanguage();
  const { role } = usePerson();
  const canEdit = role === "planner" || role === "admin";
  const [view, setView] = useSavedState<View>("tasks-view", "board");
  const [range, setRange] = useSavedState<Range>("tasks-range", "week");
  const [day, setDay] = useSavedState("tasks-day", iraqDay(0));
  const [teamFilter, setTeamFilter] = useSavedState<number | "all">("tasks-team", "all");
  const [phoneStatus, setPhoneStatus] = useSavedState<TaskStatus>("tasks-phone-status", "waiting");
  const [q, setQ] = useSavedState("tasks-q", "");
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [opts, setOpts] = useState<{ feeders: Option[]; transformers: Option[]; teams: Option[]; all: Map<number, string> }>({ feeders: [], transformers: [], teams: [], all: new Map() });
  const [sups, setSups] = useState<Supervisor[]>([]);
  const [others, setOthers] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<{ task: Task | null } | null>(null);
  const [assigning, setAssigning] = useState<Task | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const today = iraqDay(0), tomorrow = iraqDay(1);
  const [from, to] = view !== "list" ? [day, day] : range === "today" ? [today, today] : range === "tomorrow" ? [tomorrow, tomorrow] : [today, iraqDay(6)];
  const [sessions, setSessions] = useState<WorkSession[]>([]);
  const [progress, setProgress] = useState<Map<string, Progress> | null>(null); // null = not read: only the targets are shown
  const lastLoad = useRef(0); // a slow answer for a day left behind never replaces the day on screen
  const load = useCallback(async () => {
    const me = ++lastLoad.current;
    try {
      const list = await listTasks(from, to);
      const started = list.filter((x) => x.status === "in_progress" || x.status === "done").map((x) => x.id);
      const [ss, pr] = await Promise.all([listSessions(started).catch(() => []), taskProgress(list.filter(isCounted).map((x) => x.id)).catch(() => null)]);
      if (me !== lastLoad.current) return;
      setTasks(list); setSessions(ss); setProgress(pr); setFailed(false);
    } catch { if (me === lastLoad.current) setFailed(true); }
  }, [from, to]);
  // The board follows the field work: refresh every minute while the page is shown.
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 60_000);
    return () => clearInterval(id);
  }, [load]);
  const sessionsOf = (id: string) => sessions.filter((s) => s.task_id === id);
  const workLine = (x: Task) => {
    if (x.status !== "in_progress") return null;
    const ss = sessionsOf(x.id), open = ss.find((s) => !s.stopped_at);
    const d = durText(t, workedMinutes(ss));
    return open ? t("wkBoardSince").replace("{t}", clockOf(open.started_at)).replace("{d}", d) : t("wkBoardBreak").replace("{d}", d);
  };
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    listNetworkOptions().then(setOpts).catch(() => {});
    listSupervisors().then(setSups).catch(() => {});
  }, []);
  // Names of people a task was given to who are no longer active supervisors.
  useEffect(() => {
    const missing = (tasks ?? []).map((x) => x.supervisor_id).filter((id): id is string => !!id && !sups.some((s) => s.id === id) && !(id in others));
    if (missing.length) personNames(missing).then((m) => setOthers((o) => ({ ...o, ...m }))).catch(() => {});
  }, [tasks, sups, others]);

  const openNew = useCallback(() => setOpen({ task: null }), []);
  useHeaderAction(canEdit ? { label: t("newTask"), onClick: openNew } : null);

  const name = (id: number | null) => (id == null ? "—" : opts.all.get(id) ?? "—");
  const supName = (id: string | null) => (id ? sups.find((s) => s.id === id)?.full_name ?? others[id] ?? "—" : "");
  const shown = useMemo(() => {
    const words = fold(q).split(" ").filter(Boolean);
    return (tasks ?? []).filter((x) => {
      if (view !== "list" && teamFilter !== "all" && x.team_id !== teamFilter) return false;
      const hay = fold([x.code, x.area, name(x.feeder_id), supName(x.supervisor_id), ...x.transformer_ids.map(name)].join(" "));
      return words.every((w) => hay.includes(w));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, q, opts, view, teamFilter, sups, others]);
  const loadOf = useMemo(() => {
    const m = new Map<string, { tasks: number; meters: number }>();
    for (const x of tasks ?? []) {
      if (!x.supervisor_id || x.status === "cancelled" || (assigning && x.task_date !== assigning.task_date)) continue;
      const v = m.get(x.supervisor_id) ?? { tasks: 0, meters: 0 };
      m.set(x.supervisor_id, { tasks: v.tasks + 1, meters: v.meters + x.target });
    }
    return m;
  }, [tasks, assigning]);
  const dayText = (d: string) => `${d === today ? t("tkToday") + " · " : d === tomorrow ? t("tkTomorrow") + " · " : ""}${dayLabel(lang, d)}`;
  const afterChange = (m: string) => { setOpen(null); setAssigning(null); setToast(m); void load(); };

  const counted = (x: Task) => !!progress && isCounted(x);
  const installed = (x: Task) => progress?.get(x.id)?.installed ?? 0;
  /** "35 / 40 meters" for tasks already given out, else the wanted meters only. */
  const total = (xs: Task[]) => {
    if (!progress || !xs.some(isCounted)) return countText(lang, xs.reduce((a, x) => a + x.target, 0), "meters");
    const s = sumProgress(xs, progress);
    return <><Count n={s.installed} of={s.target} /> {t("tkMeters")}</>;
  };

  /* ---------- pieces ---------- */
  const Card = ({ x }: { x: Task }) => (
    <div role="button" tabIndex={0} onClick={() => setOpen({ task: x })} onKeyDown={(e) => e.key === "Enter" && setOpen({ task: x })} aria-label={x.code}
      className="block w-full cursor-pointer rounded-ctl border border-line bg-paper p-3 text-start shadow-[0_1px_2px_rgba(5,30,57,.05)] hover:border-[#c5d1de] hover:shadow-[0_6px_16px_-10px_rgba(5,30,57,.35)]">
      <span className="flex items-center justify-between gap-2 text-xs text-muted"><span className="font-semibold"><bdi>{x.code}</bdi></span><PriorityDot p={x.priority} /></span>
      <span className="mb-0.5 mt-1.5 block truncate text-[14.5px] font-semibold">{x.area}</span>
      <span className="block truncate text-xs text-muted"><bdi>{name(x.feeder_id)}</bdi> · <bdi>{x.transformer_ids.map(name).join(", ")}</bdi></span>
      {workLine(x) && <span className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-[#8a5f13]"><i className={`h-2 w-2 flex-none rounded-full ${sessionsOf(x.id).some((s) => !s.stopped_at) ? "bg-gold" : "bg-[#c9b48a]"}`} />{workLine(x)}</span>}
      <span className="mt-2.5 flex items-center gap-2 border-t border-line pt-2.5">
        {x.supervisor_id ? (
          <>
            <Avatar text={supName(x.supervisor_id)} size={24} />
            <span className="min-w-0 flex-1 truncate text-[12.5px]">{supName(x.supervisor_id)}</span>
            {!counted(x) && <span className="whitespace-nowrap text-[12.5px] text-muted"><b className="text-[13.5px] text-ink">{x.target}</b> {t("tkMeters")}</span>}
          </>
        ) : (
          <>
            <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[12.5px] text-muted"><i className="h-6 w-6 flex-none rounded-full border-[1.5px] border-dashed border-[#b6c3d1]" />{t("notAssigned")}</span>
            {canEdit && (
              <button type="button" onClick={(e) => { e.stopPropagation(); setAssigning(x); }} className="text-[12.5px] font-bold text-gold-700 hover:underline">{t("assignLink")}</button>
            )}
          </>
        )}
      </span>
      {counted(x) && (
        <span className="mt-2.5 block">
          <span className="mb-1.5 flex items-baseline justify-between text-[12.5px] text-muted">{t("tkInstalled")}<Count n={installed(x)} of={x.target} className="text-[14.5px]" /></span>
          <CountBar n={installed(x)} of={x.target} />
        </span>
      )}
    </div>
  );

  const views: View[] = ["list", "board", "teams"];
  const ViewSwitch = ({ phone }: { phone?: boolean }) => (
    <div className={`flex gap-0.5 rounded-ctl border border-line bg-paper p-[3px] ${phone ? "w-full" : "h-10"}`} role="group">
      {views.map((v) => (
        <button key={v} onClick={() => setView(v)} aria-pressed={view === v}
          className={`flex items-center justify-center gap-1.5 rounded-[9px] px-2.5 text-[13px] ${phone ? "flex-1 py-1.5" : ""} ${view === v ? "bg-navy-50 font-semibold text-navy" : "text-muted"}`}>
          <Icon name={VIEW_ICON[v]} className="h-4 w-4" />{t(v === "list" ? "vList" : v === "board" ? "vBoard" : "vTeams")}
        </button>
      ))}
    </div>
  );
  const DayNav = ({ full }: { full?: boolean }) => (
    <div className={`flex h-10 items-center gap-0.5 rounded-ctl border border-line bg-paper px-1 ${full ? "flex-1 justify-between" : ""}`}>
      <button onClick={() => setDay((d) => addDays(d, -1))} aria-label="‹" className="grid h-[30px] w-[30px] place-items-center rounded-lg text-muted hover:bg-paper-2"><Icon name="arrow" className="h-4 w-4 -scale-x-100 rtl:scale-x-100" /></button>
      <b className="whitespace-nowrap px-2 text-sm">{dayText(day)}</b>
      <button onClick={() => setDay((d) => addDays(d, 1))} aria-label="›" className="grid h-[30px] w-[30px] place-items-center rounded-lg text-muted hover:bg-paper-2"><Icon name="arrow" className="h-4 w-4 rtl:-scale-x-100" /></button>
    </div>
  );
  const TeamSelect = () => (
    <label className="flex h-10 items-center gap-2 rounded-ctl border border-line bg-paper px-3 text-[13.5px]">
      <span className="text-muted"><Icon name="teams" className="h-[15px] w-[15px]" /></span>
      <select value={teamFilter} onChange={(e) => setTeamFilter(e.target.value === "all" ? "all" : Number(e.target.value))} aria-label={t("allTeams")} className="bg-transparent outline-none" dir="auto">
        <option value="all">{t("allTeams")}</option>
        {opts.teams.map((x) => <option key={x.id} value={x.id}>{x.value}</option>)}
      </select>
    </label>
  );

  /* ---------- views ---------- */
  const board = (
    <div className="grid grid-cols-4 items-start gap-3.5">
      {BOARD.map((s) => {
        const col = shown.filter((x) => x.status === s);
        return (
          <section key={s} className="overflow-hidden rounded-tile border border-line bg-paper" style={{ borderTop: `3px solid ${STATUS_COLOR[s]}` }}>
            <div className="flex items-center gap-2 border-b border-line px-3.5 py-3">
              <b className="whitespace-nowrap text-sm">{t(s === "waiting" ? "stShortWaiting" : ST_KEY[s])}</b>
              <span className="rounded-full px-2 text-xs font-bold" style={{ color: STATUS_COLOR[s], background: `${STATUS_COLOR[s]}1f` }}>{col.length}</span>
              <span className="ms-auto whitespace-nowrap text-xs text-muted">{total(col)}</span>
            </div>
            <div className="flex min-h-[240px] flex-col gap-2.5 bg-[#f7f9fb] p-2.5">
              {col.length ? col.map((x) => <Card key={x.id} x={x} />) : <div className="rounded-ctl border-[1.5px] border-dashed border-line p-4 text-center text-[12.5px] text-muted">{t("boardEmpty")}</div>}
            </div>
          </section>
        );
      })}
    </div>
  );

  const teamRows = opts.teams.map((tm) => {
    const xs = shown.filter((x) => x.team_id === tm.id && x.status !== "cancelled");
    return { tm, xs, meters: xs.reduce((a, x) => a + x.target, 0), people: sups.filter((s) => s.team === tm.value) };
  });
  const teamsTable = (
    <div className="overflow-hidden rounded-tile border border-line bg-paper">
      <table className="w-full border-collapse text-[13.5px]">
        <thead>
          <tr className="bg-paper-2 text-xs text-muted">
            {(["colTeam", "colSups", "colTasks", "colMeters", "colStatuses"] as StringKey[]).map((k) => <th key={k} className="px-3.5 py-2.5 text-start font-semibold">{t(k)}</th>)}
          </tr>
        </thead>
        <tbody>
          {teamRows.map(({ tm, xs, meters, people }) => (
            <tr key={tm.id} className="border-t border-line">
              <td className="px-3.5 py-3"><span className="flex items-center gap-2.5"><span className="grid h-[34px] w-[34px] place-items-center rounded-[10px] bg-[#e7f0fa] text-[#2563a8]"><Icon name="teams" className="h-[17px] w-[17px]" /></span><b className="whitespace-nowrap"><bdi>{tm.value}</bdi></b></span></td>
              <td className="px-3.5 py-3"><span className="flex items-center gap-1.5">{people.map((p) => <Avatar key={p.id} text={p.full_name} size={24} />)}<span className="text-[12.5px] text-muted">{people.map((p) => p.full_name).join(lang === "ar" ? "، " : ", ") || "—"}</span></span></td>
              <td className="px-3.5 py-3"><b>{xs.length}</b></td>
              <td className="px-3.5 py-3"><b>{meters}</b></td>
              <td className="px-3.5 py-3">
                <span className="flex flex-wrap gap-1">
                  {BOARD.map((s) => { const n = xs.filter((x) => x.status === s).length; return n ? <span key={s} className="whitespace-nowrap rounded-full px-2 text-[11.5px] font-semibold" style={{ color: STATUS_COLOR[s], background: `${STATUS_COLOR[s]}1f` }}>{n} {t(ST_SHORT[s])}</span> : null; })}
                  {!xs.length && <span className="text-xs text-muted">—</span>}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  const teamsPhone = (
    <div className="flex flex-col gap-2.5">
      {teamRows.map(({ tm, xs, meters, people }) => (
        <div key={tm.id} className="rounded-tile border border-line bg-paper p-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-[34px] w-[34px] place-items-center rounded-[10px] bg-[#e7f0fa] text-[#2563a8]"><Icon name="teams" className="h-[17px] w-[17px]" /></span>
            <b className="flex-1 text-[15px]"><bdi>{tm.value}</bdi></b>
            <span className="text-[12.5px] text-muted">{countText(lang, xs.length, "tasks")} · {countText(lang, meters, "meters")}</span>
          </div>
          <div className="mt-2 text-[12.5px] text-muted">{people.map((p) => p.full_name).join(lang === "ar" ? "، " : ", ") || "—"}</div>
        </div>
      ))}
    </div>
  );

  const list = (() => {
    const days = [...new Set(shown.map((x) => x.task_date))];
    if (!days.length) return <p className="rounded-card border border-line bg-paper p-6 text-center text-sm text-muted">{q ? t("noResults") : t("tkNone")}</p>;
    return days.map((d) => {
      const xs = shown.filter((x) => x.task_date === d);
      return (
        <section key={d} className="mb-5">
          <div className="mb-2 flex items-baseline justify-between px-1 text-[13px] font-bold text-muted">
            <span>{dayText(d)}</span><span className="font-medium"><span className="hidden md:inline">{countText(lang, xs.length, "tasks")} · </span>{total(xs.filter((x) => x.status !== "cancelled"))}</span>
          </div>
          <div className="overflow-hidden rounded-[18px] border border-line bg-paper shadow-card">
            {xs.map((x) => (
              <button key={x.id} onClick={() => setOpen({ task: x })} aria-label={x.code}
                className={`flex w-full items-center gap-3 border-t border-line p-3 text-start first:border-t-0 ${x.status === "cancelled" ? "opacity-60" : ""}`}>
                <span className="grid h-10 w-10 flex-none place-items-center rounded-[12px] bg-[#e7f0fa] text-[#2563a8]"><Icon name="tasks" className="h-5 w-5" /></span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <b className="truncate text-[15px]"><bdi>{x.code}</bdi> · {x.area}</b>
                  <small className="truncate text-[12.5px] text-muted"><bdi>{name(x.feeder_id)}</bdi> · <bdi>{x.transformer_ids.map(name).join(", ")}</bdi>{x.supervisor_id && <> · {supName(x.supervisor_id)}</>}</small>
                  <span className="flex flex-wrap gap-1.5"><PriorityPill p={x.priority} /><StatusPill s={x.status} /></span>
                </span>
                {counted(x) ? <span className="w-[76px] flex-none text-center"><Count n={installed(x)} of={x.target} className="mb-1 block text-[16px]" /><CountBar n={installed(x)} of={x.target} className="h-1.5" /></span>
                  : <span className="w-[76px] flex-none text-center"><b className="block text-lg leading-tight">{x.target}</b><span className="text-[11px] text-muted">{t("tkMeters")}</span></span>}
              </button>
            ))}
          </div>
        </section>
      );
    });
  })();

  const ranges: [Range, StringKey][] = [["week", "tkWeek"], ["today", "tkToday"], ["tomorrow", "tkTomorrow"]];

  return (
    <div>
      {/* Computer: one control row */}
      <div className="mb-4 hidden items-center gap-2.5 md:flex">
        {view === "list" ? (
          <>
            <div className="flex h-10 gap-0.5 rounded-ctl border border-line bg-paper p-[3px]" role="group">
              {ranges.map(([k, l]) => (
                <button key={k} onClick={() => setRange(k)} aria-pressed={range === k}
                  className={`rounded-[9px] px-3 text-[13px] ${range === k ? "bg-navy-50 font-semibold text-navy" : "text-muted"}`}>{t(l)}</button>
              ))}
            </div>
            <div className="flex h-10 min-w-0 max-w-[340px] flex-1 items-center gap-2 rounded-ctl border border-line bg-paper focus-within:border-navy-600">
              <span className="ms-3 text-muted"><Icon name="search" className="h-[16px] w-[16px]" /></span>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("tkSearch")} aria-label={t("tkSearch")} className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none focus:outline-none focus-visible:outline-none" />
            </div>
          </>
        ) : (
          <><DayNav /><TeamSelect /></>
        )}
        <span className="flex-1" />
        <ViewSwitch />
        {canEdit && (
          <button onClick={openNew} className="transition-soft inline-flex h-10 items-center gap-2 rounded-ctl bg-navy px-4 text-sm font-semibold text-white hover:bg-navy-700">
            <Icon name="plus" className="h-[17px] w-[17px]" />{t("newTask")}
          </button>
        )}
      </div>

      {/* Phone: the view, then the day (or the range) */}
      <div className="mb-3 flex flex-col gap-2 md:hidden">
        <ViewSwitch phone />
        {view === "list" ? (
          <div className="grid grid-cols-3 gap-[3px] rounded-[14px] bg-[#e6ebf2] p-[3px]" role="group">
            {ranges.map(([k, l]) => (
              <button key={k} onClick={() => setRange(k)} aria-pressed={range === k}
                className={`rounded-[11px] py-2 text-[13px] ${range === k ? "bg-paper font-semibold shadow-[0_2px_6px_-2px_rgba(5,30,57,.25)]" : "text-muted"}`}>{t(l)}</button>
            ))}
          </div>
        ) : <DayNav full />}
      </div>

      {failed ? (
        <p className="rounded-card border border-[#f0c4b8] bg-[#fbe9e3] p-4 text-sm text-[#a4402c]">{t("saveFailed")}</p>
      ) : !tasks ? (
        <p className="p-4 text-sm text-muted">{t("loading")}</p>
      ) : view === "list" ? list : view === "teams" ? (
        <><div className="hidden md:block">{teamsTable}</div><div className="md:hidden">{teamsPhone}</div></>
      ) : (
        <>
          <div className="hidden md:block">{board}</div>
          <div className="md:hidden">
            <div className="-mx-3.5 mb-3 grid grid-cols-4 border-b border-line px-1.5" role="group">
              {BOARD.map((s) => {
                const n = shown.filter((x) => x.status === s).length;
                const on = phoneStatus === s;
                return (
                  <button key={s} onClick={() => setPhoneStatus(s)} aria-pressed={on}
                    className={`flex items-center justify-center gap-1 whitespace-nowrap border-b-[2.5px] px-0.5 pb-2 pt-2.5 text-[12.5px] ${on ? "border-gold font-bold text-navy" : "border-transparent text-muted"}`}>
                    {t(ST_SHORT[s])}<b className={`rounded-full px-1.5 text-[11px] ${on ? "bg-navy text-white" : "bg-[#e1e7ef] text-muted"}`}>{n}</b>
                  </button>
                );
              })}
            </div>
            <div className="flex flex-col gap-2.5">
              {shown.filter((x) => x.status === phoneStatus).map((x) => <Card key={x.id} x={x} />)}
              {!shown.some((x) => x.status === phoneStatus) && <p className="p-6 text-center text-sm text-muted">{t("tkNone")}</p>}
            </div>
          </div>
        </>
      )}

      {open && (
        <TaskPanel key={open.task?.id ?? "new"} task={open.task} startEditing={!open.task} canEdit={canEdit}
          feeders={opts.feeders} transformers={opts.transformers} names={opts.all}
          supervisorName={open.task ? supName(open.task.supervisor_id) : ""} sessions={open.task ? sessionsOf(open.task.id) : []} progress={open.task && counted(open.task) ? progress!.get(open.task.id) ?? { installed: 0, last: null } : undefined} teamName={open.task ? name(open.task.team_id) : ""}
          onAssign={open.task ? () => { const tk = open.task!; setOpen(null); setAssigning(tk); } : undefined}
          supervisors={sups}
          onClose={() => setOpen(null)} onDone={afterChange} />
      )}
      {assigning && (
        <AssignPanel task={assigning} supervisors={sups} load={loadOf} names={opts.all} onClose={() => setAssigning(null)} onDone={afterChange} />
      )}
      <Toast text={toast} onDone={() => setToast(null)} />
    </div>
  );
}
