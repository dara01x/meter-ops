import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { usePerson } from "@/app/session";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { countText } from "@/i18n/plural";
import { dayLabel, iraqDay } from "@/lib/dates";
import { listNetworkOptions, listTasks, type Priority, type Task, type TaskStatus } from "@/data/tasks";
import { PriorityDot } from "@/pages/tasks/TaskBits";
import { InstallBar } from "./InstallBar";

// The field supervisor's first page: their tasks today (by priority) and tomorrow.
// The last list is kept on the phone so it still shows without internet; it is cleared at sign-out.

type Saved = { at: string; tasks: Task[]; names: [number, string][] };
const ORDER: Record<Priority, number> = { urgent: 0, high: 1, normal: 2 };
const COLOR: Partial<Record<TaskStatus, string>> = { assigned: "#2563a8", in_progress: "#d49836", done: "#2c8650" };
const ST: Partial<Record<TaskStatus, [StringKey, string]>> = {
  assigned: ["stAssigned", "bg-[#e7f0fa] text-[#2563a8]"], in_progress: ["stInProgress", "bg-[#fbf1de] text-[#8a5f13]"], done: ["stDone", "bg-[#e5f3ea] text-[#2c8650]"],
};
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Baghdad" });
const read = (key: string): Saved | null => { try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; } };

export function TodayPage() {
  const { lang, t } = useLanguage();
  const me = usePerson();
  const key = `mo-today-${me.id}`;
  const today = iraqDay(0), tomorrow = iraqDay(1);
  const [data, setData] = useState<Saved | null>(() => read(key));
  const [offline, setOffline] = useState(false);
  const [open, setOpen] = useState<Task | null>(null);

  const load = useCallback(async () => {
    if (!navigator.onLine) { setOffline(true); return; }
    try {
      const [tasks, opts] = await Promise.all([listTasks(today, tomorrow), listNetworkOptions()]);
      const mine = tasks.filter((x) => x.supervisor_id === me.id && x.status !== "cancelled");
      const used = new Set(mine.flatMap((x) => [x.feeder_id, ...x.transformer_ids]));
      const saved: Saved = { at: new Date().toISOString(), tasks: mine, names: [...opts.all].filter(([id]) => used.has(id)) };
      setData(saved); setOffline(false);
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

  const names = useMemo(() => new Map(data?.names ?? []), [data]);
  const name = (id: number) => names.get(id) ?? "—";
  const sorted = (d: string) => (data?.tasks ?? []).filter((x) => x.task_date === d).sort((a, b) => ORDER[a.priority] - ORDER[b.priority] || a.code.localeCompare(b.code));
  const todays = sorted(today), tomorrows = sorted(tomorrow);
  const meters = todays.reduce((a, x) => a + x.target, 0);

  const Card = ({ x, small }: { x: Task; small?: boolean }) => {
    const st = ST[x.status];
    return (
      <button onClick={() => setOpen(x)} aria-label={x.code}
        className={`relative mb-2.5 block w-full overflow-hidden rounded-[18px] border border-line bg-paper text-start shadow-card ${small ? "px-3.5 py-3" : "p-3.5"}`}>
        <span className="absolute inset-y-0 start-0 w-1" style={{ background: COLOR[x.status] ?? "#a6b2c0" }} />
        <span className="flex items-center justify-between gap-2 text-xs text-muted">
          <b className="font-semibold"><bdi>{x.code}</bdi></b>
          <span className="flex items-center gap-2"><PriorityDot p={x.priority} />{st && <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${st[1]}`}>{t(st[0])}</span>}</span>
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

  return (
    <div className="mx-auto max-w-[760px]">
      {offline && (
        <div className="mb-3 flex items-center gap-2.5 rounded-tile bg-[#3a2a0e] px-3 py-2.5 text-[12.5px] text-[#f6e2bb]" role="status">
          <Icon name="wifiOff" className="h-[18px] w-[18px] flex-none" />
          <span><b className="text-white">{t("fdOffline")}</b> {data && t("fdOfflineSub").replace("{time}", timeOf(data.at))}</span>
        </div>
      )}
      <InstallBar />

      {!data ? <p className="p-4 text-sm text-muted">{t("loading")}</p> : todays.length === 0 ? (
        <div className="mb-4 rounded-[18px] border border-line bg-paper px-4 py-6 text-center">
          <span className="mx-auto mb-2.5 grid h-[60px] w-[60px] place-items-center rounded-[18px] bg-[#e5f3ea] text-[#2c8650]"><Icon name="check" className="h-7 w-7" /></span>
          <b className="block text-base">{t("fdNoTasks")}</b>
          <p className="mb-0 mt-1 text-[13px] text-muted">{t("fdNoTasksSub")}</p>
        </div>
      ) : (
        <>
          <div className="mb-3.5 flex items-center gap-2.5 rounded-tile border border-line bg-paper p-3 shadow-card">
            <span className="grid h-10 w-10 flex-none place-items-center rounded-[12px] bg-[#e7f0fa] text-[#2563a8]"><Icon name="today" className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1">
              <b className="block text-[15px]">{t("fdSum").replace("{tasks}", countText(lang, todays.length, "tasks")).replace("{meters}", countText(lang, meters, "meters"))}</b>
              {me.team && <small className="text-[12.5px] text-muted"><bdi>{me.team}</bdi></small>}
            </span>
            <span className="text-end text-[11.5px] text-muted">{t("fdUpdated")}<br /><bdi>{timeOf(data.at)}</bdi></span>
          </div>
          <div className="mb-2 px-1 text-[13px] font-bold text-muted">{t("fdToday")}</div>
          {todays.map((x) => <Card key={x.id} x={x} />)}
        </>
      )}

      {tomorrows.length > 0 && (
        <>
          <div className="mb-2 mt-1.5 px-1 text-[13px] font-bold text-muted">{t("fdTomorrow").replace("{day}", dayLabel(lang, tomorrow))}</div>
          {tomorrows.map((x) => <Card key={x.id} x={x} small />)}
        </>
      )}

      {open && <FieldTask task={open} name={name} onClose={() => setOpen(null)} />}
    </div>
  );
}

function FieldTask({ task, name, onClose }: { task: Task; name: (id: number) => string; onClose: () => void }) {
  const { t } = useLanguage();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const st = ST[task.status];
  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={task.code}>
      <div className="absolute inset-0 hidden bg-navy-900/35 md:block" onClick={onClose} />
      <div className="absolute inset-0 flex flex-col bg-paper-2 md:inset-y-0 md:start-auto md:end-0 md:w-[440px]">
        <div className="flex flex-none items-center gap-2.5 border-b border-line bg-paper p-3.5" style={{ paddingTop: "max(14px, env(safe-area-inset-top))" }}>
          <button onClick={onClose} aria-label={t("fdBack")} className="grid h-[34px] w-[34px] flex-none place-items-center rounded-full bg-[#e1e7ef]"><Icon name="arrow" className="h-4 w-4 -scale-x-100 rtl:scale-x-100" /></button>
          <span className="min-w-0 flex-1"><b className="block truncate text-base"><bdi>{task.code}</bdi> · {task.area}</b>{st && <span className="text-[12.5px] text-muted">{t(st[0])}</span>}</span>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3">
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
          <div className="flex items-center gap-2.5 rounded-tile border-[1.5px] border-dashed border-[#c9d5e2] bg-paper-2 p-3 text-[12.5px] text-muted">
            <Icon name="pin" className="h-[18px] w-[18px] flex-none" />{t("fdSoonMap")}
          </div>
        </div>
        <div className="flex-none border-t border-line bg-paper px-3.5 pb-4 pt-3">
          <button disabled className="flex w-full items-center justify-center gap-2 rounded-ctl bg-gold py-3.5 text-[15px] font-semibold text-navy opacity-55"><Icon name="play" className="h-[17px] w-[17px]" />{t("fdStart")}</button>
          <p className="mb-0 mt-2 text-center text-[12px] text-muted">{t("fdStartSoon")}</p>
        </div>
      </div>
    </div>
  );
}
