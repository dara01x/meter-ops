import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { fmtDateTime } from "@/lib/dates";
import { mapLink } from "@/lib/location";
import { surveyColor, surveyPhotoUrls, type Survey, type SurveyColor } from "@/data/surveys";
import { MAP_COLORS } from "@/pages/map/mapModel";

// Small pieces of the bill collector survey shared by the collector's page and the office's Surveys page.

/** Each colour group on the map and in the counts (client 2026-12-22): تجاوز red, غير نظامي orange, نظامي grey,
 *  green = a meter installed there. */
export const COLOR_DOT: Record<SurveyColor, string> = { tajawuz: MAP_COLORS.back, not_nizami: MAP_COLORS.irr, nizami: MAP_COLORS.not, done: MAP_COLORS.ok };

/** One survey's answers (a card over the map). who / place are filled on the office page. */
export function SurveyCard({ s, who, place, onClose }: { s: Survey; who?: string | null; place?: string; onClose: () => void }) {
  const { t } = useLanguage();
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    let on = true;
    surveyPhotoUrls([s.photo_meter, s.photo_paper]).then((u) => { if (on) setUrls(u); }).catch(() => {});
    return () => { on = false; };
  }, [s.photo_meter, s.photo_paper]);
  const pic = (p: string | null, k: StringKey) => p && (
    <a href={urls[p]} target="_blank" rel="noopener noreferrer" className="relative h-24 flex-1 overflow-hidden rounded-lg bg-paper-3">
      {urls[p] && <img src={urls[p]} alt={t(k)} className="h-full w-full object-cover" />}
      <span className="absolute inset-x-0 bottom-0 bg-black/55 px-1.5 py-0.5 text-center text-[11px] font-semibold text-white">{t(k)}</span>
    </a>
  );
  const row = (k: StringKey, v: string) => <div className="flex justify-between gap-3"><span className="text-muted">{t(k)}</span><b className="text-end"><bdi>{v}</bdi></b></div>;
  return (
    <div className="rounded-tile border border-line bg-paper p-3.5 text-[13.5px] leading-relaxed shadow-float">
      <div className="mb-1.5 flex items-center gap-2">
        <i className="inline-block h-3 w-3 rounded-full" style={{ background: COLOR_DOT[surveyColor(s)] }} />
        <b className="flex-1 text-[15px]">{t(s.nizami === null ? "svRes_tajawuz" : s.nizami ? "svNizami" : "svNotNizami")}</b>
        <button type="button" onClick={onClose} aria-label={t("ifClose")} className="grid h-8 w-8 place-items-center rounded-full bg-paper-3"><Icon name="x" className="h-4 w-4" /></button>
      </div>
      {row("svMeter", t(s.has_meter ? "svYes" : "svNo"))}
      {s.has_paper !== null && row("svPaper", t(s.has_paper ? "svYes" : "svNo"))}
      {s.coupon_match !== null && row("svMatch", t(s.coupon_match ? "svRes_matching" : "svRes_not_matching"))}
      {s.phase && row("svQPhase", t(s.phase === "single" ? "svPhaseSingle" : "svPhaseThree"))}
      {s.wrong && row("svQWrong", t(s.wrong === "single_meter_three_cable" ? "svWrong1" : "svWrong2"))}
      {s.comment && row("svComment", s.comment)}
      {(s.photo_meter || s.photo_paper) && <div className="mt-1.5 flex gap-2">{pic(s.photo_meter, "svPhotoMeter")}{pic(s.photo_paper, "svPhotoPaper")}</div>}
      {s.meter && <p className="m-0 mt-1 rounded-lg bg-[#e1f2e6] px-2.5 py-1.5 text-[13px] font-semibold text-ok">{t("svDone").replace("{c}", s.meter)}</p>}
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-1.5 text-[12.5px] text-muted">
        <bdi>{fmtDateTime(s.surveyed_at)}</bdi>
        {who && <bdi>{who}</bdi>}
        {place && <bdi>{place}</bdi>}
        <a href={mapLink(s.latitude, s.longitude)} target="_blank" rel="noopener noreferrer" className="font-semibold text-navy underline">{t("svOpenMap")}</a>
      </div>
    </div>
  );
}
