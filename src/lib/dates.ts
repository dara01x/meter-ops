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
