import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { getFix } from "@/lib/location";
import { shrinkPhoto } from "@/lib/photo";
import { saveSurvey, surveyReady, type Phase, type Survey, type SurveyPhoto, type Wrong } from "@/data/surveys";

// One house's survey (the diagram approved 2026-12-23): take the location, then two questions that are always asked,
// ميزانية? and ورقة كهرباء?, each with a required photo on yes. Both there → do they match? With a ميزانية → نظامي (single
// or three phase) or غير نظامي (which mismatch); without one it is تجاوز. A comment; Save.
// The id is made once per form, so pressing Save again after a failed send saves one survey.

type Fix = { lat: number; lng: number; acc: number };
type Shot = SurveyPhoto & { url: string };
type Props = { start: Fix | null; onSaved: (s: Survey) => void; onClose: () => void };

export function SurveyForm({ start, onSaved, onClose }: Props) {
  const { t } = useLanguage();
  const [id] = useState(() => crypto.randomUUID());
  const [fix, setFix] = useState<Fix | null>(start);
  const [locating, setLocating] = useState(false);
  const [locFailed, setLocFailed] = useState(false);
  const [hasMeter, setHasMeter] = useState<boolean | null>(null);
  const [hasPaper, setHasPaper] = useState<boolean | null>(null);
  const [photoMeter, setPhotoMeter] = useState<Shot | null>(null);
  const [photoPaper, setPhotoPaper] = useState<Shot | null>(null);
  const urls = useRef<string[]>([]);
  const [couponMatch, setCouponMatch] = useState<boolean | null>(null);
  const [nizami, setNizami] = useState<boolean | null>(null);
  const [phase, setPhase] = useState<Phase | null>(null);
  const [wrong, setWrong] = useState<Wrong | null>(null);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [busy, onClose]);

  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const take = async (file: File | undefined, set: (s: Shot) => void) => {
    if (!file) return;
    setErr(null);
    try {
      const blob = await shrinkPhoto(file), url = URL.createObjectURL(blob);
      urls.current.push(url); set({ id: crypto.randomUUID(), blob, url });
    } catch { setErr(t("svErrPhoto")); }
  };

  const locate = async () => {
    setLocating(true); setLocFailed(false); setErr(null);
    const f = await getFix(20_000);
    setLocating(false);
    if (f) setFix(f); else setLocFailed(true);
  };

  const result = hasMeter === false ? "tajawuz" : hasMeter && nizami !== null ? (nizami ? "nizami" : "not_nizami") : null;
  const answers = { hasMeter, photoMeter, hasPaper, photoPaper, couponMatch, nizami, phase, wrong };
  const ready = !!fix && surveyReady(answers);
  const both = !!hasMeter && !!hasPaper;
  const noPhoto = (hasMeter && !photoMeter) || (hasPaper && !photoPaper);

  const save = async () => {
    if (!fix) return setErr(t("svErrLoc"));
    if (noPhoto) return setErr(t("svErrNoPhoto"));
    if (!ready || hasMeter === null || hasPaper === null) return setErr(t("svErrAnswer"));
    setBusy(true); setErr(null);
    try { onSaved(await saveSurvey({ id, lat: fix.lat, lng: fix.lng, acc: fix.acc, ...answers, hasMeter, hasPaper, comment })); }
    catch (e) { setErr(/fetch|network/i.test(e instanceof Error ? e.message : "") ? t("svErrNet") : t("svErrSave")); setBusy(false); }
  };

  const choice = <V,>(value: V | null, set: (v: V) => void, opts: [V, StringKey][], cols = 2) => (
    <div className={`grid gap-2 ${cols === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
      {opts.map(([v, k]) => (
        <button key={String(v)} type="button" aria-pressed={value === v} onClick={() => { set(v); setErr(null); }}
          className={`min-h-[52px] rounded-ctl border-[1.5px] px-3 py-2.5 text-[15px] font-semibold ${value === v ? "border-navy bg-navy text-white" : "border-line bg-paper text-ink"}`}>{t(k)}</button>
      ))}
    </div>
  );
  const photo = (k: StringKey, shot: Shot | null, set: (s: Shot) => void) => (
    <label className={`relative mt-2.5 flex h-40 cursor-pointer flex-col items-center justify-center gap-1.5 overflow-hidden rounded-ctl text-center text-[14px] ${shot ? "bg-navy-700" : "border-[1.5px] border-dashed border-gold bg-paper-2 text-ink"}`}>
      {shot ? <img src={shot.url} alt={t(k)} className="absolute inset-0 h-full w-full object-contain" /> : <><Icon name="camera" className="h-7 w-7 text-navy-500" /><b>{t(k)} <span className="text-bad">*</span></b></>}
      {shot && <span className="absolute bottom-2 end-2 rounded-lg bg-black/60 px-2.5 py-1 text-[12.5px] font-semibold text-white">{t("ifRetake")}</span>}
      <input type="file" accept="image/*" capture="environment" className="sr-only" aria-label={t(k)} onChange={(e) => { void take(e.target.files?.[0], set); e.target.value = ""; }} />
    </label>
  );
  const q = (n: number, k: StringKey, body: React.ReactNode) => (
    <section className="rounded-tile border border-line bg-paper p-3.5">
      <h3 className="m-0 mb-2.5 flex items-center gap-2 text-[15px] font-bold"><span className="grid h-6 w-6 place-items-center rounded-full bg-navy text-xs text-white">{n}</span>{t(k)}</h3>
      {body}
    </section>
  );

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-paper-2" role="dialog" aria-modal="true" aria-label={t("svFormT")}>
      <div className="flex flex-none items-center gap-3 border-b border-line bg-paper px-3.5 py-3" style={{ paddingTop: "max(12px, env(safe-area-inset-top))" }}>
        <button type="button" onClick={onClose} disabled={busy} aria-label={t("cancel")} className="grid h-9 w-9 place-items-center rounded-full bg-paper-3"><Icon name="x" className="h-4 w-4" /></button>
        <b className="flex-1 text-[17px]">{t("svFormT")}</b>
        {result && <span className={`rounded-full px-3 py-1 text-[13px] font-bold ${result === "tajawuz" ? "bg-[#fbe3df] text-bad" : result === "nizami" ? "bg-paper-3 text-ink" : "bg-[#fdf0dc] text-[#8a5f13]"}`}>{t(`svCat_${result}`)}</span>}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3">
        {q(1, "svQLoc", fix ? (
          <div className="flex items-center gap-3 rounded-ctl bg-[#e1f2e6] px-3 py-2.5 text-[14px] text-ok">
            <Icon name="check" className="h-5 w-5" /><span className="flex-1 font-semibold">{t("svLocOk").replace("{m}", String(Math.round(fix.acc)))}</span>
            <button type="button" onClick={() => void locate()} disabled={locating} className="rounded-lg border border-ok/40 bg-paper px-2.5 py-1 text-[12.5px] font-semibold">{t(locating ? "svLocating" : "svLocAgain")}</button>
          </div>
        ) : (
          <>
            <button type="button" onClick={() => void locate()} disabled={locating}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-ctl bg-gold text-[16px] font-bold text-navy disabled:opacity-60">
              <Icon name="pin" className="h-5 w-5" />{t(locating ? "svLocating" : "svLocTake")}
            </button>
            {locFailed && <p className="m-0 mt-2 text-[13px] text-bad">{t("svLocFailed")}</p>}
          </>
        ))}
        {q(2, "svQMeter", <>
          {choice(hasMeter, (v: boolean) => { setHasMeter(v); if (!v) { setCouponMatch(null); setNizami(null); setPhase(null); setWrong(null); } }, [[true, "svYes"], [false, "svNo"]])}
          {hasMeter && photo("svPhotoMeter", photoMeter, setPhotoMeter)}
        </>)}
        {q(3, "svQPaper", <>
          {choice(hasPaper, (v: boolean) => { setHasPaper(v); if (!v) setCouponMatch(null); }, [[true, "svYes"], [false, "svNo"]])}
          {hasPaper && photo("svPhotoPaper", photoPaper, setPhotoPaper)}
        </>)}
        {both && q(4, "svQCoupon", choice(couponMatch, setCouponMatch, [[true, "svRes_matching"], [false, "svRes_not_matching"]]))}
        {hasMeter && hasPaper !== null && q(both ? 5 : 4, "svQNizami", choice(nizami, (v: boolean) => { setNizami(v); if (v) setWrong(null); else setPhase(null); }, [[true, "svNizami"], [false, "svNotNizami"]]))}
        {hasMeter && nizami === true && q(both ? 6 : 5, "svQPhase", choice(phase, setPhase, [["single", "svPhaseSingle"], ["three", "svPhaseThree"]]))}
        {hasMeter && nizami === false && q(both ? 6 : 5, "svQWrong", choice(wrong, setWrong, [["single_meter_three_cable", "svWrong1"], ["three_meter_single_cable", "svWrong2"]], 1))}
        {hasMeter !== null && hasPaper !== null && (
          <section className="rounded-tile border border-line bg-paper p-3.5">
            <label htmlFor="sv-comment" className="mb-2 block text-[15px] font-bold">{t("svComment")}</label>
            <textarea id="sv-comment" rows={3} maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t("svCommentPh")}
              className="w-full rounded-ctl border border-line bg-paper-2 px-3 py-2.5 text-[15px] outline-none focus:border-navy-600 focus:bg-paper" />
          </section>
        )}
      </div>
      <div className="flex flex-none flex-col gap-2 border-t border-line bg-paper p-3" style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}>
        {err && <p className="m-0 text-[13px] text-bad" role="alert">{err}</p>}
        <button type="button" onClick={() => void save()} disabled={busy}
          className={`min-h-[52px] rounded-ctl text-[16px] font-bold ${ready ? "bg-navy text-white" : "bg-paper-3 text-muted"} disabled:opacity-60`}>{t(busy ? "svSaving" : "svSave")}</button>
      </div>
    </div>
  );
}
