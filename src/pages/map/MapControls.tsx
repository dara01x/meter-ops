import { useLanguage } from "@/i18n/LanguageContext";
import { MAP_COLORS, type BaseMap, type ColorMode, type Model, type Shown } from "./mapModel";

type Prefs = { base: BaseMap; mode: ColorMode; shown: Shown };
const fmt = (n: number) => n.toLocaleString("en-US");

/** Streets or satellite, what is shown, and how customers are coloured. Kept on the device. */
export function LayersCard({ prefs, seesInstalls, onChange, onClose }: { prefs: Prefs; seesInstalls: boolean; onChange: (p: Prefs) => void; onClose: () => void }) {
  const { t } = useLanguage();
  const sw = (k: keyof Shown, label: string, mark: React.ReactNode) => (
    <div className="flex items-center gap-3 py-1.5">
      {mark}<span className="flex-1 text-[13.5px]">{label}</span>
      <button type="button" role="switch" aria-checked={prefs.shown[k]} aria-label={label} onClick={() => onChange({ ...prefs, shown: { ...prefs.shown, [k]: !prefs.shown[k] } })}
        className={`relative h-6 w-10 flex-none rounded-full transition-colors ${prefs.shown[k] ? "bg-navy" : "bg-paper-3"}`}>
        <span className={`absolute top-[3px] h-[18px] w-[18px] rounded-full bg-paper shadow-soft transition-all ${prefs.shown[k] ? "start-[19px]" : "start-[3px]"}`} />
      </button>
    </div>
  );
  return (
    <div className="absolute inset-x-2.5 bottom-[118px] z-40 rounded-card border border-line bg-paper p-4 shadow-float md:inset-x-auto md:bottom-auto md:end-3 md:top-16 md:w-[300px]"
      role="dialog" aria-label={t("mpLayers")} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <h4 className="m-0 mb-2 text-[12.5px] font-semibold text-muted">{t("mpBase")}</h4>
      <div className="grid grid-cols-2 gap-2">
        {(["streets", "sat"] as BaseMap[]).map((b) => (
          <button key={b} type="button" onClick={() => onChange({ ...prefs, base: b })} aria-pressed={prefs.base === b}
            className={`rounded-tile border-[1.5px] p-1.5 text-[12.5px] font-semibold ${prefs.base === b ? "border-navy shadow-[0_0_0_3px_rgba(5,30,57,.1)]" : "border-line"}`}>
            <i className={`mb-1.5 block h-12 rounded-[9px] ${b === "sat" ? "map-swatch-sat" : "map-swatch-streets"}`} />{t(b === "sat" ? "mpSat" : "mpStreets")}
          </button>
        ))}
      </div>
      <h4 className="m-0 mb-1 mt-4 text-[12.5px] font-semibold text-muted">{t("mpShow")}</h4>
      {sw("tr", t("mpTr"), <span className="h-3 w-3 rounded-[3px] bg-gold" />)}
      {sw("cu", t("mpCu"), <span className="h-3 w-3 rounded-full bg-map-reg" />)}
      {seesInstalls && sw("inst", t("mpIn"), <span className="h-3 w-3 rounded-full bg-map-ok ring-2 ring-paper ring-offset-0" />)}
      {seesInstalls && <>
      <h4 className="m-0 mb-2 mt-3 text-[12.5px] font-semibold text-muted">{t("mpColorBy")}</h4>
      <div className="grid grid-cols-2 gap-1 rounded-ctl bg-paper-2 p-1">
        {([["prog", "mpByProg"], ["kind", "mpByKind"]] as const).map(([m, k]) => (
          <button key={m} type="button" onClick={() => onChange({ ...prefs, mode: m })} aria-pressed={prefs.mode === m}
            className={`rounded-[9px] px-1 py-1.5 text-[12.5px] ${prefs.mode === m ? "bg-paper font-semibold text-ink shadow-soft" : "text-muted"}`}>{t(k)}</button>
        ))}
      </div></>}
    </div>
  );
}

/** What the colours mean, and (by installation) how far the work has come. */
export function Legend({ prefs, model }: { prefs: Prefs; model: Model }) {
  const { t } = useLanguage();
  const dot = (c: string, label: string, n?: number) => (
    <span className="flex items-center gap-2 whitespace-nowrap"><i className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: c }} />{label}{n !== undefined && <b className="ms-auto ps-3 font-semibold">{fmt(n)}</b>}</span>
  );
  // Every installed meter counts, matched to a customer or not; "not yet" is the customers with none.
  let ok = 0, wait = 0, back = 0;
  for (const m of model.inst) { if (m.status === "approved") ok++; else if (m.status === "pending") wait++; else back++; }
  const notYet = model.data.cu.id.length - model.instOf.size;
  return (
    <div className="absolute bottom-[132px] start-2.5 z-10 flex min-w-[168px] flex-col gap-1.5 rounded-tile border border-line bg-paper/95 px-3 py-2.5 text-[12px] shadow-float backdrop-blur md:bottom-4 md:start-3">
      {prefs.shown.tr && <span className="flex items-center gap-2"><i className="h-2.5 w-2.5 flex-none rounded-[3px] bg-gold ring-[1.5px] ring-gold-700/50" />{t("mpLgTr")}</span>}
      {prefs.mode === "kind" && <>{dot(MAP_COLORS.reg, t("mpLgReg"))}{dot(MAP_COLORS.enc, t("mpLgEnc"))}</>}
      {prefs.mode === "prog" && <>
        {dot(MAP_COLORS.ok, t("mpLgOk"), ok)}{dot(MAP_COLORS.wait, t("mpLgWait"), wait)}{back > 0 && dot(MAP_COLORS.back, t("mpLgBack"), back)}{dot(MAP_COLORS.not, t("mpLgNot"), notYet)}
      </>}
    </div>
  );
}
