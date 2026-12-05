import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Avatar } from "@/components/layout/Avatar";
import { useLanguage } from "@/i18n/LanguageContext";
import { countText } from "@/i18n/plural";
import { assignTask, type Supervisor, type Task } from "@/data/tasks";
import { PriorityDot } from "./TaskBits";

type Props = {
  task: Task; supervisors: Supervisor[]; load: Map<string, { tasks: number; meters: number }>; names: Map<number, string>;
  onClose: () => void; onDone: (msg: string) => void;
};

// Give a task to a supervisor: the supervisors listed under their team, each with their load that day.
// Computer: a side panel. Phone: a full screen with the button at the foot.
export function AssignPanel({ task, supervisors, load, names, onClose, onDone }: Props) {
  const { lang, t } = useLanguage();
  const [pick, setPick] = useState<string | null>(task.supervisor_id);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const teams = [...new Set(supervisors.map((s) => s.team ?? ""))].sort((a, b) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)));
  const nameOf = (id: string | null) => supervisors.find((s) => s.id === id)?.full_name ?? "";

  async function save(id: string | null) {
    setErr(null);
    setBusy(true);
    try {
      await assignTask(task.id, id);
      onDone(id ? t("assignedTo").replace("{code}", task.code).replace("{name}", nameOf(id)) : t("unassigned").replace("{code}", task.code));
    } catch (e) {
      setErr((e as { message?: string }).message?.includes("started") ? t("errStarted") : t("saveFailed"));
    } finally { setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={t("assignTitle")}>
      <div className="absolute inset-0 hidden bg-navy-900/35 md:block" onClick={onClose} />
      <div className="absolute inset-0 flex flex-col bg-paper md:inset-y-0 md:start-auto md:end-0 md:w-[430px] md:shadow-[0_0_40px_-12px_rgba(3,20,42,.45)]">
        <div className="flex flex-none items-start gap-3 border-b border-line px-[18px] pb-3.5 pt-4" style={{ paddingTop: "max(16px, env(safe-area-inset-top))" }}>
          <div className="min-w-0 flex-1">
            <small className="block text-[12px] text-muted">{t("assignTitle")}</small>
            <b className="my-0.5 block truncate text-[17px]"><bdi>{task.code}</bdi> · {task.area}</b>
            <span className="flex flex-wrap items-center gap-x-1.5 text-[12.5px] text-muted">
              <bdi>{names.get(task.feeder_id) ?? "—"}</bdi> · <bdi>{task.transformer_ids.map((id) => names.get(id) ?? "—").join(", ")}</bdi> · {task.target} {t("tkMeters")} · <PriorityDot p={task.priority} />
            </span>
          </div>
          <button onClick={onClose} aria-label={t("cancel")} className="grid h-8 w-8 flex-none place-items-center rounded-[9px] border border-line bg-paper">
            <Icon name="x" className="h-[15px] w-[15px]" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-auto px-[18px] py-3.5">
          <p className="mb-2.5 mt-0 text-[12.5px] font-bold text-muted">{t("pickSup")}</p>
          {supervisors.length === 0 && <p className="rounded-ctl bg-paper-2 p-3 text-[13px] text-muted">{t("noSups")}</p>}
          {teams.map((team) => {
            const sups = supervisors.filter((s) => (s.team ?? "") === team);
            return (
              <div key={team || "none"} className="mb-3.5">
                <h5 className="m-0 mb-1.5 flex items-center justify-between text-[12.5px] font-semibold text-muted">
                  <bdi>{team || t("noTeamSup")}</bdi><span>{t("supCount").replace("{n}", String(sups.length))}</span>
                </h5>
                {sups.map((s) => {
                  const on = pick === s.id;
                  const l = load.get(s.id);
                  return (
                    <button key={s.id} type="button" aria-pressed={on} onClick={() => setPick(s.id)}
                      className={`mb-1.5 flex w-full items-center gap-2.5 rounded-ctl border px-3 py-2.5 text-start ${on ? "border-navy bg-navy-50" : "border-line bg-paper hover:bg-[#fafbfd]"}`}>
                      <Avatar text={s.full_name} size={34} />
                      <span className="min-w-0 flex-1">
                        <b className="block truncate text-sm">{s.full_name}</b>
                        <span className="mt-1 flex items-center gap-2 text-[11.5px] text-muted">
                          <span className="h-1 w-[70px] overflow-hidden rounded bg-paper-2"><i className="block h-full bg-[#8aa3bd]" style={{ width: `${Math.min(100, (l?.meters ?? 0) * 1.5)}%` }} /></span>
                          {l?.tasks ? `${countText(lang, l.tasks, "tasks")} · ${countText(lang, l.meters, "meters")}` : t("supLoadNone")}
                        </span>
                      </span>
                      <span className={`h-[18px] w-[18px] flex-none rounded-full ${on ? "border-[5px] border-navy" : "border-2 border-[#b6c3d1]"}`} />
                    </button>
                  );
                })}
              </div>
            );
          })}
          <p className="mb-0 mt-1 rounded-[10px] bg-paper-2 px-3 py-2.5 text-[12px] text-muted">{t("assignNote")}</p>
          {err && <p role="alert" className="mb-0 mt-3 rounded-ctl border border-[#f0c4b8] bg-[#fbe9e3] px-3 py-2 text-[13px] text-[#a4402c]">{err}</p>}
        </div>

        <div className="flex flex-none gap-2.5 border-t border-line px-[18px] pb-4 pt-3">
          <button onClick={() => pick && save(pick)} disabled={busy || !pick || pick === task.supervisor_id}
            className="transition-soft flex-1 rounded-ctl bg-navy py-3 text-sm font-semibold text-white hover:bg-navy-700 disabled:opacity-50">{t("assignBtn")}</button>
          {task.supervisor_id && (
            <button onClick={() => save(null)} disabled={busy} className="flex-1 rounded-ctl border border-line bg-paper py-3 text-sm font-semibold">{t("unassignBtn")}</button>
          )}
        </div>
      </div>
    </div>
  );
}
