import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { usePerson } from "@/app/session";
import { useLanguage } from "@/i18n/LanguageContext";
import { countText } from "@/i18n/plural";
import { dayLabel, iraqDay } from "@/lib/dates";
import { listMyEarlierOpenTasks, listNetworkOptions, listTasks, type Priority, type Task, type TaskStatus } from "@/data/tasks";
import { listSessions, type WorkSession } from "@/data/work";
import { PriorityDot } from "@/pages/tasks/TaskBits";
import { keepTaskArea, type OutItem } from "@/data/outbox";
import { applyOutbox } from "@/lib/outboxView";
import { InstallBar } from "./InstallBar";
import { InstallForm } from "./InstallForm";
import { OutboxSheet } from "./OutboxSheet";
import { ReturnedBox } from "./ReturnedBox";
import { useOutbox } from "./useOutbox";
import { FIELD_ST, FieldTask, RunCard } from "./FieldTask";

// The field supervisor's first page: the work running now, their tasks today (by priority), unfinished ones
// from earlier days, and tomorrow. The last list is kept on the phone so it still shows without internet;
// it is cleared at sign-out.

type Saved = { at: string; tasks: Task[]; names: [number, string][]; sessions?: WorkSession[] };
const ORDER: Record<Priority, number> = { urgent: 0, high: 1, normal: 2 };
const COLOR: Partial<Record<TaskStatus, string>> = { assigned: "#2563a8", in_progress: "#d49836", done: "#2c8650" };
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Baghdad" });
const read = (key: string): Saved | null => { try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; } };

export function TodayPage() {
  const { lang, t } = useLanguage();
  const me = usePerson();
  const key = `mo-today-${me.id}`;
  const today = iraqDay(0), tomorrow = iraqDay(1);
  const [data, setData] = useState<Saved | null>(() => read(key));
  const [offline, setOffline] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [stopNow, setStopNow] = useState(false);
  const [outOpen, setOutOpen] = useState(false);
  const [fixing, setFixing] = useState<OutItem | null>(null);
  const [allSent, setAllSent] = useState(false);
  const ob = useOutbox(me.id);

  const load = useCallback(async () => {
    if (!navigator.onLine) { setOffline(true); return; }
    try {
      const [tasks, earlier, opts] = await Promise.all([listTasks(today, tomorrow), listMyEarlierOpenTasks(me.id, today), listNetworkOptions()]);
      const mine = [...earlier, ...tasks.filter((x) => x.supervisor_id === me.id && x.status !== "cancelled")];
      const sessions = await listSessions(mine.map((x) => x.id));
      const used = new Set(mine.flatMap((x) => [x.feeder_id, ...x.transformer_ids]));
      const saved: Saved = { at: new Date().toISOString(), tasks: mine, names: [...opts.all].filter(([id]) => used.has(id)), sessions };
      setData(saved); setOffline(false);
      // Keep each open task's transformers and nearby customers on the phone, for working without internet.
      mine.filter((x) => x.task_date <= today && (x.status === "assigned" || x.status === "in_progress")).forEach((x) => void keepTaskArea(x.id));
      try { localStorage.setItem(key, JSON.stringify(saved)); } catch { /* full or blocked: the screen still works */ }
    } catch { setOffline(true); }
  }, [today, tomorrow, me.id, key]);

  useEffect(() => {
    void load();
    const id = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 60_000);
    const again = () => void load();
    window.addEventListener("online", again); window.addEventListener("focus", again);
    const off = () => setOffline(true);
    window.addEventListener("offline", off);
    return () => { clearInterval(id); window.removeEventListener("online", again); window.removeEventListener("focus", again); window.removeEventListener("offline", off); };
  }, [load]);

  // What was sent from the outbox is now in the database: read the list again, and say so for a few seconds.
  const lastTick = useRef(ob.sentTick);
  useEffect(() => {
    if (ob.sentTick === lastTick.current) return;
    lastTick.current = ob.sentTick; void load();
    if (ob.waiting === 0 && ob.bad === 0) { setAllSent(true); const id = setTimeout(() => setAllSent(false), 6000); return () => clearTimeout(id); }
  }, [ob.sentTick, ob.waiting, ob.bad, load]);

  // The tasks and sessions as they are on the phone: the last answer of the database plus starts and stops still waiting.
  const view = useMemo(() => (data ? applyOutbox(data.tasks, data.sessions ?? [], ob.items, me.id) : null), [data, ob.items, me.id]);

  const names = useMemo(() => new Map(data?.names ?? []), [data]);
  const name = (id: number) => names.get(id) ?? "—";
  const sessions = view?.sessions ?? [];
  const running = sessions.find((s) => !s.stopped_at) ?? null;
  const runningTask = running ? view?.tasks.find((x) => x.id === running.task_id) ?? null : null;
  const byDay = (pick: (x: Task) => boolean) => (view?.tasks ?? []).filter(pick).sort((a, b) => ORDER[a.priority] - ORDER[b.priority] || a.code.localeCompare(b.code));
  const earlier = byDay((x) => x.task_date < today && x.id !== running?.task_id);
  const todays = byDay((x) => x.task_date === today && x.id !== running?.task_id);
  const tomorrows = byDay((x) => x.task_date === tomorrow);
  const allToday = byDay((x) => x.task_date === today);
  const meters = allToday.reduce((a, x) => a + x.target, 0);
  const openTask = openId ? view?.tasks.find((x) => x.id === openId) ?? null : null;

  const Card = ({ x, small }: { x: Task; small?: boolean }) => {
    const st = FIELD_ST[x.status];
    return (
      <button onClick={() => { setStopNow(false); setOpenId(x.id); }} aria-label={x.code}
        className={`relative mb-2.5 block w-full overflow-hidden rounded-[18px] border border-line bg-paper text-start shadow-card ${small ? "px-3.5 py-3" : "p-3.5"}`}>
        <span className="absolute inset-y-0 start-0 w-1" style={{ background: COLOR[x.status] ?? "#a6b2c0" }} />
        <span className="flex items-center justify-between gap-2 text-xs text-muted">
          <b className="font-semibold"><bdi>{x.code}</bdi></b>
          <span className="flex items-center gap-2"><PriorityDot p={x.priority} />{st && <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${st[1]}`}>{x.status === "in_progress" ? t("wkOnBreak") : t(st[0])}</span>}</span>
        </span>
        <span className={`block font-bold ${small ? "mt-1 text-[15px]" : "mb-0.5 mt-1.5 text-[17px]"}`}>{x.area}</span>
        <span className="block truncate text-[13px] text-muted"><bdi>{name(x.feeder_id)}</bdi> · <bdi>{x.transformer_ids.map(name).join(", ")}</bdi></span>
        {!small && (
          <span className="mt-3 flex items-center gap-2.5">
            <span className="flex items-baseline gap-1"><b className="text-xl">{x.target}</b><span className="text-[12.5px] text-muted">{t("tkMeters")}</span></span>
            <span className="ms-auto grid h-9 w-9 place-items-center rounded-[12px] bg-navy text-white"><Icon name="arrow" className="h-[17px] w-[17px] rtl:-scale-x-100" /></span>
          </span>
        )}
      </button>
    );
  };
  const title = (s: string, first = false) => <div className={`mb-2 px-1 text-[13px] font-bold text-muted ${first ? "" : "mt-1.5"}`}>{s}</div>;

  return (
    <div className="mx-auto max-w-[760px]">
      {offline && (
        <div className="mb-3 flex items-center gap-2.5 rounded-tile bg-[#3a2a0e] px-3 py-2.5 text-[12.5px] text-[#f6e2bb]" role="status">
          <Icon name="wifiOff" className="h-[18px] w-[18px] flex-none" />
          <span><b className="text-white">{t("fdOffline")}</b> {t("fdOfflineKeep")} {data && t("fdOfflineSub").replace("{time}", timeOf(data.at))}</span>
        </div>
      )}
      <ReturnedBox userId={me.id} tick={ob.sentTick} items={ob.items} />
      <InstallBar />
      {(ob.items.length > 0 || allSent) && (
        <button onClick={() => setOutOpen(true)} className={`mb-3 flex w-full items-center gap-3 rounded-tile border bg-paper p-3 text-start shadow-card ${ob.bad ? "border-bad/40" : "border-[#ecd3a5]"}`}>
          <span className={`grid h-10 w-10 flex-none place-items-center rounded-[12px] ${allSent && !ob.items.length ? "bg-[#e5f3ea] text-[#2c8650]" : ob.bad ? "bg-bad/10 text-bad" : "bg-[#fbf1de] text-[#8a5f13]"}`}>
            <Icon name={allSent && !ob.items.length ? "check" : "send"} className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <b className="block text-[14.5px]">{allSent && !ob.items.length ? t("obAllSent") : ob.sending ? t("obBoxSending").replace("{n}", String(ob.waiting)) : ob.waiting ? t("obBoxWait").replace("{n}", String(ob.waiting)) : t("obBoxFix").replace("{n}", String(ob.bad))}</b>
            <small className="text-[12px] text-muted">{ob.bad && ob.waiting ? t("obBoxFix").replace("{n}", String(ob.bad)) : t("obBoxSub")}</small>
          </span>
          <Icon name="arrow" className="h-4 w-4 flex-none text-muted rtl:-scale-x-100" />
        </button>
      )}

      {running && runningTask && (
        <RunCard task={runningTask} session={running} name={name}
          queued={ob.items.some((i) => i.kind === "start" && i.state === "wait" && i.start?.sessionId === running.id)}
          onDetails={() => { setStopNow(false); setOpenId(runningTask.id); }} onStop={() => { setStopNow(true); setOpenId(runningTask.id); }} />
      )}

      {!data ? <p className="p-4 text-sm text-muted">{t("loading")}</p> : allToday.length === 0 && !earlier.length && !running ? (
        <div className="mb-4 rounded-[18px] border border-line bg-paper px-4 py-6 text-center">
          <span className="mx-auto mb-2.5 grid h-[60px] w-[60px] place-items-center rounded-[18px] bg-[#e5f3ea] text-[#2c8650]"><Icon name="check" className="h-7 w-7" /></span>
          <b className="block text-base">{t("fdNoTasks")}</b>
          <p className="mb-0 mt-1 text-[13px] text-muted">{t("fdNoTasksSub")}</p>
        </div>
      ) : (
        <>
          {allToday.length > 0 && (
            <div className="mb-3.5 flex items-center gap-2.5 rounded-tile border border-line bg-paper p-3 shadow-card">
              <span className="grid h-10 w-10 flex-none place-items-center rounded-[12px] bg-[#e7f0fa] text-[#2563a8]"><Icon name="today" className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1">
                <b className="block text-[15px]">{t("fdSum").replace("{tasks}", countText(lang, allToday.length, "tasks")).replace("{meters}", countText(lang, meters, "meters"))}</b>
                {me.team && <small className="text-[12.5px] text-muted"><bdi>{me.team}</bdi></small>}
              </span>
              <span className="text-end text-[11.5px] text-muted">{t("fdUpdated")}<br /><bdi>{timeOf(data.at)}</bdi></span>
            </div>
          )}
          {earlier.length > 0 && <>{title(t("fdEarlier"), true)}{earlier.map((x) => <Card key={x.id} x={x} />)}</>}
          {todays.length > 0 && <>{title(t("fdToday"), !earlier.length)}{todays.map((x) => <Card key={x.id} x={x} />)}</>}
        </>
      )}

      {tomorrows.length > 0 && (
        <>
          {title(t("fdTomorrow").replace("{day}", dayLabel(lang, tomorrow)))}
          {tomorrows.map((x) => <Card key={x.id} x={x} small />)}
        </>
      )}

      {outOpen && <OutboxSheet userId={me.id} items={ob.items} sending={ob.sending} onFix={(i) => setFixing(i)} onClose={() => setOutOpen(false)} />}
      {fixing && (() => {
        const task = view?.tasks.find((x) => x.id === fixing.taskId);
        return task ? <InstallForm task={task} userId={me.id} fixItem={fixing} onClose={() => setFixing(null)} onSent={() => void load()} /> : null;
      })()}

      {openTask && (
        <FieldTask task={openTask} sessions={sessions.filter((s) => s.task_id === openTask.id)} running={running} name={name}
          offline={offline} askStop={stopNow} onChanged={load} onClose={() => { setOpenId(null); setStopNow(false); }} />
      )}
    </div>
  );
}
