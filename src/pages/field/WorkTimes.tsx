import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { mapLink } from "@/lib/location";
import { workedMinutes, type WorkSession } from "@/data/work";

// The starts and stops of a task, each with its time, accuracy and a map link, and the total.
// Shown to the supervisor in the field and to the planner in the task's panel.

type T = (k: StringKey) => string;
export const clockOf = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Baghdad" });
export const durText = (t: T, min: number) => (min >= 60 ? t("durHM").replace("{h}", String(Math.floor(min / 60))).replace("{m}", String(min % 60)) : t("durM").replace("{m}", String(min)));
/** A running clock: 03:28:14. */
export const stopwatch = (fromIso: string, now = Date.now()) => {
  const s = Math.max(0, Math.floor((now - Date.parse(fromIso)) / 1000));
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, "0")).join(":");
};

/** Reached the database more than 2 minutes after it happened (sent from the phone's outbox). */
const lateBy = (at: string, received?: string | null) => !!received && Date.parse(received) - Date.parse(at) > 120_000;

type Row = { kind: "start" | "back" | "break" | "finish"; at: string; lat: number | null; lng: number | null; acc: number | null; late: boolean };

export function WorkTimes({ sessions, className = "" }: { sessions: WorkSession[]; className?: string }) {
  const { t } = useLanguage();
  if (!sessions.length) return null;
  const rows: Row[] = [];
  sessions.forEach((s, i) => {
    rows.push({ kind: i === 0 ? "start" : "back", at: s.started_at, lat: s.start_lat, lng: s.start_lng, acc: s.start_accuracy, late: lateBy(s.started_at, s.start_received_at) });
    if (s.stopped_at) rows.push({ kind: s.stop_kind === "finish" ? "finish" : "break", at: s.stopped_at, lat: s.stop_lat, lng: s.stop_lng, acc: s.stop_accuracy, late: lateBy(s.stopped_at, s.stop_received_at) });
  });
  const LOOK: Record<Row["kind"], [StringKey, "play" | "pause" | "flag", string]> = {
    start: ["wkEvStart", "play", "bg-[#e5f3ea] text-[#2c8650]"], back: ["wkEvBack", "play", "bg-[#e5f3ea] text-[#2c8650]"],
    break: ["wkEvBreak", "pause", "bg-[#fbf1de] text-[#8a5f13]"], finish: ["wkEvFinish", "flag", "bg-[#e7f0fa] text-[#2563a8]"],
  };
  const finished = sessions.every((s) => s.stopped_at);
  return (
    <div className={`rounded-tile border border-line bg-paper p-3.5 ${className}`}>
      <span className="mb-2 block text-[12.5px] font-bold text-muted">{t("wkTimes")}</span>
      <ol className="m-0 list-none p-0">
        {rows.map((r, i) => {
          const [label, icon, tone] = LOOK[r.kind];
          return (
            <li key={i} className="flex items-start gap-2.5 border-t border-line py-2.5 text-[13px] first:border-t-0 first:pt-0">
              <span className={`grid h-7 w-7 flex-none place-items-center rounded-[9px] ${tone}`}><Icon name={icon} className="h-[15px] w-[15px]" /></span>
              <span className="min-w-0 flex-1">
                <b className="block font-semibold">{t(label)}</b>
                <small className="block text-[11.5px] text-muted"><bdi dir="ltr">{clockOf(r.at)}</bdi>{r.late && <span className="ms-1 rounded-full bg-gold-100 px-1.5 py-px text-[10.5px] font-semibold text-gold-700">{t("wkSentLate")}</span>} · {r.lat != null && r.acc != null ? t("wkLocAcc").replace("{m}", String(Math.round(r.acc))) : t("wkNoLoc")}</small>
              </span>
              {r.lat != null && r.lng != null && (
                <a href={mapLink(r.lat, r.lng)} target="_blank" rel="noreferrer" className="inline-flex flex-none items-center gap-1 text-[11.5px] font-semibold text-[#2563a8]">
                  <Icon name="pin" className="h-3 w-3" />{t("wkPlace")}
                </a>
              )}
            </li>
          );
        })}
      </ol>
      {finished && <p className="mb-0 mt-2 text-[12.5px] font-semibold text-muted">{t("wkTotal").replace("{d}", durText(t, workedMinutes(sessions)))}</p>}
    </div>
  );
}
