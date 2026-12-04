import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useHeaderAction } from "@/components/layout/HeaderAction";
import { usePerson } from "@/app/session";
import { useLanguage } from "@/i18n/LanguageContext";
import { countText } from "@/i18n/plural";
import { dayLabel, iraqDay } from "@/lib/dates";
import { listNetworkOptions, listTasks, type Option, type Task } from "@/data/tasks";
import { Toast } from "@/pages/users/Toast";
import { PriorityPill, StatusPill } from "./TaskBits";
import { TaskPanel } from "./TaskPanel";

type Range = "week" | "today" | "tomorrow";
const fold = (s: string) => s.toLowerCase().replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ").trim();

// The planner's tasks: this week / today / tomorrow, a card per task, New task and the task panel.
export function TasksPage() {
  const { lang, t } = useLanguage();
  const { role } = usePerson();
  const canEdit = role === "planner" || role === "admin";
  const [range, setRange] = useState<Range>("week");
  const [q, setQ] = useState("");
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [opts, setOpts] = useState<{ feeders: Option[]; transformers: Option[]; all: Map<number, string> }>({ feeders: [], transformers: [], all: new Map() });
  const [open, setOpen] = useState<{ task: Task | null } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const today = iraqDay(0), tomorrow = iraqDay(1);
  const [from, to] = range === "today" ? [today, today] : range === "tomorrow" ? [tomorrow, tomorrow] : [today, iraqDay(6)];
  const load = useCallback(async () => {
    try { setTasks(await listTasks(from, to)); setFailed(false); } catch { setFailed(true); }
  }, [from, to]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { listNetworkOptions().then(setOpts).catch(() => {}); }, []);

  const openNew = useCallback(() => setOpen({ task: null }), []);
  useHeaderAction(canEdit ? { label: t("newTask"), onClick: openNew } : null);

  const name = (id: number) => opts.all.get(id) ?? "—";
  const shown = useMemo(() => {
    const words = fold(q).split(" ").filter(Boolean);
    return (tasks ?? []).filter((x) => {
      const hay = fold([x.code, x.area, name(x.feeder_id), ...x.transformer_ids.map(name)].join(" "));
      return words.every((w) => hay.includes(w));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, q, opts]);
  const days = [...new Set(shown.map((x) => x.task_date))];
  const dayTitle = (d: string) => `${d === today ? t("tkToday") + " · " : d === tomorrow ? t("tkTomorrow") + " · " : ""}${dayLabel(lang, d)}`;
  const metersOf = (d: string) => shown.filter((x) => x.task_date === d && x.status !== "cancelled").reduce((a, x) => a + x.target, 0);

  const tabs: [Range, string][] = [["week", t("tkWeek")], ["today", t("tkToday")], ["tomorrow", t("tkTomorrow")]];

  return (
    <div>
      <div className="mb-3.5 flex flex-col gap-2.5 md:flex-row md:items-center">
        <div className="grid grid-cols-3 gap-[3px] rounded-[14px] bg-[#e6ebf2] p-[3px] md:flex md:gap-1 md:rounded-tile md:border md:border-line md:bg-paper md:p-1 md:shadow-card" role="group">
          {tabs.map(([k, l]) => (
            <button key={k} onClick={() => setRange(k)} aria-pressed={range === k}
              className={`whitespace-nowrap rounded-[11px] px-3 py-2 text-[13px] md:rounded-ctl md:text-[13.5px] ${range === k ? "bg-paper font-semibold text-ink shadow-[0_2px_6px_-2px_rgba(5,30,57,.25)] md:bg-navy md:text-white" : "text-muted"}`}>{l}</button>
          ))}
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-ctl border border-line bg-paper focus-within:border-navy-600 md:max-w-[420px]">
          <span className="ms-3 text-muted"><Icon name="search" className="h-[17px] w-[17px]" /></span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("tkSearch")} aria-label={t("tkSearch")}
            className="min-w-0 flex-1 bg-transparent py-2.5 text-sm outline-none focus:outline-none focus-visible:outline-none" />
        </div>
        {canEdit && (
          <button onClick={openNew} className="transition-soft ms-auto hidden items-center gap-2 rounded-ctl bg-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy-700 md:inline-flex">
            <Icon name="plus" className="h-[17px] w-[17px]" />{t("newTask")}
          </button>
        )}
      </div>

      {failed ? (
        <p className="rounded-card border border-[#f0c4b8] bg-[#fbe9e3] p-4 text-sm text-[#a4402c]">{t("saveFailed")}</p>
      ) : !tasks ? (
        <p className="p-4 text-sm text-muted">{t("loading")}</p>
      ) : shown.length === 0 ? (
        <p className="rounded-card border border-line bg-paper p-6 text-center text-sm text-muted">{q ? t("noResults") : t("tkNone")}</p>
      ) : days.map((d) => {
        const list = shown.filter((x) => x.task_date === d);
        return (
          <section key={d} className="mb-5">
            <div className="mb-2 flex items-baseline justify-between px-1 text-[13px] font-bold text-muted">
              <span>{dayTitle(d)}</span>
              <span className="font-medium"><span className="hidden md:inline">{countText(lang, list.length, "tasks")} · </span>{countText(lang, metersOf(d), "meters")}</span>
            </div>
            {/* Computer: cards */}
            <div className="hidden grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-3.5 md:grid">
              {list.map((x) => (
                <button key={x.id} onClick={() => setOpen({ task: x })} aria-label={x.code}
                  className={`transition-soft flex flex-col overflow-hidden rounded-card border border-line bg-paper text-start shadow-card hover:-translate-y-[3px] hover:shadow-lift ${x.status === "cancelled" ? "opacity-60" : ""}`}>
                  <span className="flex items-center gap-2.5 bg-gradient-to-br from-[#e7f0fa] to-[#f6f9fd] px-4 pb-2.5 pt-3.5">
                    <span className="grid h-10 w-10 flex-none place-items-center rounded-[12px] bg-white text-[#2563a8]"><Icon name="tasks" className="h-5 w-5" /></span>
                    <span className="min-w-0 flex-1"><b className="block text-base"><bdi>{x.code}</bdi></b><small className="block truncate text-[12.5px] text-muted">{x.area}</small></span>
                    <PriorityPill p={x.priority} />
                  </span>
                  <span className="flex flex-col gap-2 px-4 pb-3.5 pt-2.5">
                    <span className="flex items-center gap-2 text-[13.5px]"><span className="text-muted"><Icon name="feeder" className="h-4 w-4" /></span><bdi>{name(x.feeder_id)}</bdi></span>
                    <span className="flex flex-wrap gap-1.5">{x.transformer_ids.map((id) => <span key={id} className="rounded-full bg-[#fbf1de] px-2.5 py-0.5 text-xs font-semibold text-[#8a5f13]"><bdi>{name(id)}</bdi></span>)}</span>
                  </span>
                  <span className="mt-auto flex items-center justify-between gap-2 border-t border-line px-4 py-2.5 text-[13px]">
                    <span><b className="text-lg">{x.target}</b> <span className="text-muted">{t("tkMeters")}</span></span>
                    <StatusPill s={x.status} />
                  </span>
                </button>
              ))}
            </div>
            {/* Phone: one grouped card */}
            <div className="overflow-hidden rounded-[18px] border border-line bg-paper shadow-card md:hidden">
              {list.map((x) => (
                <button key={x.id} onClick={() => setOpen({ task: x })} aria-label={x.code}
                  className={`flex w-full items-start gap-3 border-t border-line p-3 text-start first:border-t-0 ${x.status === "cancelled" ? "opacity-60" : ""}`}>
                  <span className="grid h-10 w-10 flex-none place-items-center rounded-[12px] bg-[#e7f0fa] text-[#2563a8]"><Icon name="tasks" className="h-5 w-5" /></span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <b className="truncate text-[15px]"><bdi>{x.code}</bdi> · {x.area}</b>
                    <small className="truncate text-[12.5px] text-muted"><bdi>{name(x.feeder_id)}</bdi> · <bdi>{x.transformer_ids.map(name).join(", ")}</bdi></small>
                    <span className="flex flex-wrap gap-1.5"><PriorityPill p={x.priority} /><StatusPill s={x.status} /></span>
                  </span>
                  <span className="flex-none text-center"><b className="block text-lg leading-tight">{x.target}</b><span className="text-[11px] text-muted">{t("tkMeters")}</span></span>
                </button>
              ))}
            </div>
          </section>
        );
      })}

      {open && (
        <TaskPanel key={open.task?.id ?? "new"} task={open.task} startEditing={!open.task} canEdit={canEdit}
          feeders={opts.feeders} transformers={opts.transformers} names={opts.all}
          onClose={() => setOpen(null)} onDone={(m) => { setOpen(null); setToast(m); void load(); }} />
      )}
      <Toast text={toast} onDone={() => setToast(null)} />
    </div>
  );
}
