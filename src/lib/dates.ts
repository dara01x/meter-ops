import type { Lang } from "@/i18n/strings";

/** Today's date in Iraq time, written in full (Western digits in both languages). */
export function iraqDate(lang: Lang, d = new Date()): string {
  try {
    return d.toLocaleDateString(lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", {
      weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Baghdad",
    });
  } catch {
    return d.toDateString();
  }
}

/** The hour in Iraq (0-23), for "Good morning / Good evening". */
export function iraqHour(d = new Date()): number {
  try {
    return Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Baghdad" }).format(d));
  } catch {
    return d.getHours();
  }
}

/** Today's date in Iraq as YYYY-MM-DD (plus a number of days). */
export function iraqDay(addDays = 0, d = new Date()): string {
  const s = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Baghdad", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  if (!addDays) return s;
  const x = new Date(`${s}T12:00:00Z`);
  x.setUTCDate(x.getUTCDate() + addDays);
  return x.toISOString().slice(0, 10);
}

/** "Thursday 4/12" from YYYY-MM-DD (Western digits in both languages). */
export function dayLabel(lang: Lang, ymd: string): string {
  const x = new Date(`${ymd}T12:00:00Z`);
  const wd = x.toLocaleDateString(lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", { weekday: "long", timeZone: "UTC" });
  return `${wd} ${x.getUTCDate()}/${x.getUTCMonth() + 1}`;
}

/** "08/12/2026 13:36" in Iraq time, from a stored UTC time. */
export function fmtDateTime(iso: string): string {
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Baghdad", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
    return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
  } catch {
    return iso.slice(0, 16).replace("T", " ");
  }
}
