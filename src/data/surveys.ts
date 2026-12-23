import { supabase, readAll } from "./supabase";
import type { Cell } from "@/lib/xlsx";
import { fmtDateTime } from "@/lib/dates";

// Bill collector survey (second version, migration 20261223090000_survey_two_questions_photos). A bill collector visits
// each house before the install team and always answers two questions: a ميزانية (the old meter)? a ورقة كهرباء (the
// coupon)? Each yes needs its photo. Both there → do they match? No ميزانية → تجاوز, with or without a paper; else نظامي
// (single or three phase) or غير نظامي (which mismatch); a comment; the phone's location. The database saves it
// (save_house_survey: the same id twice saves once), adds the nearest transformer and feeder, and decides who reads it
// (a collector his own; planner, engineer, manager and admin all).

export type SurveyResult = "tajawuz" | "no_paper" | "not_matching" | "matching";
export type Phase = "single" | "three";
export type Wrong = "single_meter_three_cable" | "three_meter_single_cable";
export type Survey = {
  id: string; collector_id: string | null; surveyed_at: string;
  latitude: number; longitude: number; accuracy_m: number | null;
  has_meter: boolean; photo_meter: string | null;
  has_paper: boolean | null; photo_paper: string | null; // has_paper null: a survey from the first version of the form
  coupon_match: boolean | null; nizami: boolean | null; phase: Phase | null; wrong: Wrong | null;
  comment: string | null; result: SurveyResult; transformer_id: number | null; feeder_id: number | null;
  collector_name: string | null;
  meter: string | null; // an installed meter sent within ~15 m (INS-…): the house is done (2026-12-22)
};
/** The map colour group (client 2026-12-22): تجاوز red, غير نظامي orange, نظامي grey, green = a meter installed there. */
export type SurveyColor = "tajawuz" | "not_nizami" | "nizami" | "done";
export const SURVEY_COLORS: SurveyColor[] = ["tajawuz", "not_nizami", "nizami", "done"];
export const surveyColor = (s: Pick<Survey, "meter" | "result" | "nizami">): SurveyColor =>
  s.meter ? "done" : s.result === "tajawuz" ? "tajawuz" : s.nizami ? "nizami" : "not_nizami";
export type SurveyInput = {
  id: string; lat: number; lng: number; acc: number | null;
  hasMeter: boolean; photoMeter: SurveyPhoto | null; hasPaper: boolean; photoPaper: SurveyPhoto | null;
  couponMatch: boolean | null; nizami: boolean | null; phase: Phase | null; wrong: Wrong | null; comment: string;
};
/** A photo taken on the phone (already made smaller). Its own id is its file name, so a photo taken again is a new file. */
export type SurveyPhoto = { id: string; blob: Blob };
const BUCKET = "survey-photos";

/** Every survey this person may read (a collector: his own), newest first, with the collector's name and the meter
 *  installed there if any (house_surveys_list, read in pages of 1,000). */
export async function listSurveys(): Promise<Survey[]> {
  return readAll<Survey>((a, b) => supabase.rpc("house_surveys_list", { p_from: a, p_to: b }) as never);
}

/** Upload one survey photo; the same photo sent again after a lost connection counts as uploaded. */
async function uploadPhoto(user: string, survey: string, kind: "meter" | "paper", p: SurveyPhoto): Promise<string> {
  const path = `${user}/${survey}/${kind}-${p.id}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, p.blob, { contentType: "image/jpeg", upsert: false });
  if (error && !/already exists|duplicate/i.test(error.message) && String((error as { statusCode?: string | number }).statusCode) !== "409") throw new Error(error.message);
  return path;
}

const urlCache = new Map<string, { url: string; at: number }>();
/** Links to survey photos (valid for an hour; kept for 50 minutes). */
export async function surveyPhotoUrls(paths: (string | null)[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {}, need: string[] = [];
  for (const p of new Set(paths.filter((x): x is string => !!x))) {
    const c = urlCache.get(p);
    if (c && Date.now() - c.at < 50 * 60_000) out[p] = c.url; else need.push(p);
  }
  if (need.length) {
    const { data } = await supabase.storage.from(BUCKET).createSignedUrls(need, 3600);
    for (const d of data ?? []) if (d.signedUrl && d.path) { out[d.path] = d.signedUrl; urlCache.set(d.path, { url: d.signedUrl, at: Date.now() }); }
  }
  return out;
}

/** Save one survey: the photos first, then the answers. Answers that do not apply are sent empty; the database checks them again. */
export async function saveSurvey(i: SurveyInput): Promise<Survey> {
  const has = i.hasMeter;
  const user = (await supabase.auth.getSession()).data.session?.user.id;
  if (!user) throw new Error("Not signed in.");
  const [photoMeter, photoPaper] = await Promise.all([
    has && i.photoMeter ? uploadPhoto(user, i.id, "meter", i.photoMeter) : null,
    i.hasPaper && i.photoPaper ? uploadPhoto(user, i.id, "paper", i.photoPaper) : null,
  ]);
  const { data, error } = await supabase.rpc("save_house_survey", {
    p_id: i.id, p_lat: i.lat, p_lng: i.lng, p_accuracy: i.acc === null ? null : Math.round(i.acc),
    p_has_meter: has, p_photo_meter: photoMeter, p_has_paper: i.hasPaper, p_photo_paper: photoPaper,
    p_coupon_match: has && i.hasPaper ? i.couponMatch : null, p_nizami: has ? i.nizami : null,
    p_phase: has && i.nizami ? i.phase : null, p_wrong: has && i.nizami === false ? i.wrong : null,
    p_comment: i.comment.trim() || null,
  });
  if (error) throw new Error(error.message);
  const d = data as Survey; // the saved row has no name or meter yet
  return { ...d, collector_name: d.collector_name ?? null, meter: d.meter ?? null };
}

/** Is the form complete enough to save? (The location is checked apart.) */
export function surveyReady(i: Omit<SurveyInput, "id" | "lat" | "lng" | "acc" | "comment" | "hasMeter" | "hasPaper"> & { hasMeter: boolean | null; hasPaper: boolean | null }): boolean {
  if (i.hasMeter === null || i.hasPaper === null) return false;
  if ((i.hasMeter && !i.photoMeter) || (i.hasPaper && !i.photoPaper)) return false;
  if (!i.hasMeter) return true;
  if ((i.hasPaper && i.couponMatch === null) || i.nizami === null) return false;
  return i.nizami ? i.phase !== null : i.wrong !== null;
}

export type SurveyCounts = Record<SurveyColor, number> & { all: number };
export function surveyCounts(rows: Survey[]): SurveyCounts {
  const c: SurveyCounts = { all: rows.length, tajawuz: 0, not_nizami: 0, nizami: 0, done: 0 };
  for (const r of rows) c[surveyColor(r)]++;
  return c;
}

/** The Iraq day (YYYY-MM-DD) a survey was made. */
export const surveyDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Baghdad" });

const RESULT_AR: Record<SurveyResult, string> = { tajawuz: "تجاوز", no_paper: "بدون ورقة كهرباء", not_matching: "غير مطابق", matching: "مطابق" };
const WRONG_AR: Record<Wrong, string> = { single_meter_three_cable: "مقياس أحادي الطور على كيبل ثلاثي الطور", three_meter_single_cable: "مقياس ثلاثي الطور على كيبل أحادي الطور" };
const yesNo = (v: boolean | null) => (v === null ? "" : v ? "نعم" : "لا");

/** The surveys on screen as an Excel sheet (Arabic headings, like the office's other sheets). */
export function surveysSheet(rows: Survey[], lookup: (id: number | null) => string): Cell[][] {
  const head = ["التاريخ", "الجابي", "النتيجة", "ميزانية", "ورقة كهرباء", "المطابقة", "نظامي", "الطور", "الخطأ", "ملاحظة",
    "أقرب محولة", "المغذي", "خط العرض", "خط الطول", "دقة الموقع (م)", "الخريطة", "تم التركيب"];
  return [head, ...rows.map((r) => [
    fmtDateTime(r.surveyed_at), r.collector_name ?? "", RESULT_AR[r.result], yesNo(r.has_meter), yesNo(r.has_paper),
    r.coupon_match === null ? "" : r.coupon_match ? "مطابق" : "غير مطابق", r.nizami === null ? "" : r.nizami ? "نظامي" : "غير نظامي",
    r.phase === "single" ? "أحادي" : r.phase === "three" ? "ثلاثي" : "", r.wrong ? WRONG_AR[r.wrong] : "", r.comment ?? "",
    lookup(r.transformer_id), lookup(r.feeder_id), r.latitude, r.longitude, r.accuracy_m ?? "",
    `https://www.google.com/maps?q=${r.latitude.toFixed(6)},${r.longitude.toFixed(6)}`, r.meter ?? "",
  ])];
}
