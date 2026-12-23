import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import { iraqDay } from "@/lib/dates";
import { watchLocation } from "@/lib/location";
import { listSurveys, SURVEY_COLORS, surveyCounts, surveyDay, type Survey } from "@/data/surveys";
import { Toast } from "@/pages/users/Toast";
import { SurveyForm } from "./SurveyForm";
import { COLOR_DOT, SurveyCard } from "./SurveyBits";

const SurveyMap = lazy(() => import("./SurveyMap"));

// The bill collector's page (2026-12-22): his map (houses grey, his surveys coloured, his location), today's counts,
// and "Survey this house", which opens the form. He sees only his own surveys (the database decides).
export function SurveyPage() {
  const { t } = useLanguage();
  const [rows, setRows] = useState<Survey[]>([]);
  const [failed, setFailed] = useState(false);
  const [me, setMe] = useState<{ lat: number; lng: number; acc: number } | null>(null);
  const [form, setForm] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => { try { setRows(await listSurveys()); setFailed(false); } catch { setFailed(true); } }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => watchLocation((_s, f) => { if (f) setMe(f); }), []);

  const today = useMemo(() => surveyCounts(rows.filter((r) => surveyDay(r.surveyed_at) === iraqDay(0))), [rows]);
  const open = rows.find((r) => r.id === sel) ?? null;
  const saved = (s: Survey) => { setForm(false); setRows((x) => [s, ...x.filter((y) => y.id !== s.id)]); setToast(t("svSaved")); };

  return (
    <div className="-mx-3 flex h-[calc(100dvh-236px)] min-h-[460px] flex-col md:mx-0 md:h-[calc(100vh-150px)]">
      <div className="flex flex-none gap-1 overflow-x-auto whitespace-nowrap px-3 pb-2 pt-3 text-[12px] md:pt-0 md:gap-1.5 md:px-0">
        <span className="flex-none rounded-full bg-navy px-2.5 py-1 font-semibold text-white">{t("svToday")} <b>{today.all}</b></span>
        {SURVEY_COLORS.map((k) => (
          <span key={k} className="flex flex-none items-center gap-1 rounded-full border border-line bg-paper px-2 py-1"><i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: COLOR_DOT[k] }} />{t(`svCat_${k}`)} <b>{today[k]}</b></span>
        ))}
      </div>
      {failed && <p className="mx-3 mb-2 rounded-ctl bg-[#fbe9e3] px-3 py-2 text-[13px] text-bad md:mx-0">{t("svLoadFailed")}</p>}
      <div className="relative min-h-0 flex-1">
        <Suspense fallback={<div className="h-full animate-pulse bg-paper-3" />}>
          <SurveyMap surveys={rows} houses me={me} selected={sel} onPick={setSel} follow className="h-full md:rounded-tile md:border md:border-line" />
        </Suspense>
        {open && <div className="absolute inset-x-2 bottom-2 z-10"><SurveyCard s={open} onClose={() => setSel(null)} /></div>}
      </div>
      <div className="flex flex-none flex-col gap-2 border-t border-line bg-paper px-3 py-3 md:mt-3 md:rounded-tile md:border">
        <p className="m-0 text-[12.5px] text-muted">{t("svHint")}</p>
        <button type="button" onClick={() => { setSel(null); setForm(true); }}
          className="flex min-h-[54px] items-center justify-center gap-2 rounded-ctl bg-gold text-[16px] font-bold text-navy">
          <Icon name="pin" className="h-5 w-5" />{t("svStart")}
        </button>
      </div>
      {form && <SurveyForm start={null} onClose={() => setForm(false)} onSaved={saved} />}
      <Toast text={toast} onDone={() => setToast(null)} />
    </div>
  );
}
