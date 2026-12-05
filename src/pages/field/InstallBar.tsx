import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { canPromptInstall, dismissInstall, installDismissed, isInstalled, isIOS, isPhone, onInstallChange, promptInstall } from "@/lib/install";

// "Install the app on your phone": shown on a phone that has not installed it yet. Android gets the browser's own
// install offer; iPhone (and any phone without the offer) gets a short step guide.
export function InstallBar() {
  const { t } = useLanguage();
  const [, force] = useState(0);
  const [hidden, setHidden] = useState(() => isInstalled() || installDismissed() || !isPhone());
  const [guide, setGuide] = useState(false);
  useEffect(() => onInstallChange(() => force((n) => n + 1)), []);
  if (hidden && !guide) return null;

  async function install() {
    if (canPromptInstall()) { if (await promptInstall()) setHidden(true); return; }
    setGuide(true);
  }

  return (
    <>
      {!hidden && (
        <div className="mb-3.5 flex items-center gap-3 rounded-tile border border-[#ecd3a5] bg-gradient-to-br from-gold-50 to-paper p-3">
          <span className="grid h-10 w-10 flex-none place-items-center rounded-[12px] bg-navy"><img src="/brand/logo-mark-light.svg" alt="" className="w-6" /></span>
          <span className="min-w-0 flex-1"><b className="block text-sm">{t("instBar")}</b><small className="text-[12px] text-muted">{t("instBarSub")}</small></span>
          <span className="flex flex-none flex-col items-center gap-1">
            <button onClick={install} className="inline-flex items-center gap-1.5 rounded-ctl bg-navy px-3 py-2 text-[13px] font-semibold text-white">
              <Icon name="download" className="h-4 w-4" />{t("instBtn")}
            </button>
            <button onClick={() => { dismissInstall(); setHidden(true); }} className="text-[11.5px] text-muted">{t("instLater")}</button>
          </span>
        </div>
      )}
      {guide && <InstallGuide onClose={() => setGuide(false)} />}
    </>
  );
}

export function InstallGuide({ onClose }: { onClose: () => void }) {
  const { t } = useLanguage();
  const [os, setOs] = useState<"a" | "i">(isIOS() ? "i" : "a");
  const steps: [StringKey, StringKey | null][] = os === "a"
    ? [["instA1", null], ["instA2", "instA2b"], ["instA3", "instA3b"]]
    : [["instI1", null], ["instI2", "instI2b"], ["instI3", "instI3b"]];
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-paper-2" role="dialog" aria-modal="true" aria-label={t("instTitle")}>
      <div className="flex flex-none items-center gap-2.5 border-b border-line bg-paper p-3.5" style={{ paddingTop: "max(14px, env(safe-area-inset-top))" }}>
        <button onClick={onClose} aria-label={t("cancel")} className="grid h-[34px] w-[34px] place-items-center rounded-full bg-[#e1e7ef]"><Icon name="x" className="h-[15px] w-[15px]" /></button>
        <b className="text-base">{t("instTitle")}</b>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3.5">
        <div className="pt-1.5 text-center">
          <span className="mx-auto mb-2.5 grid h-[76px] w-[76px] place-items-center rounded-[20px] bg-gradient-to-br from-navy to-navy-600 shadow-[0_12px_24px_-12px_rgba(5,30,57,.6)]"><img src="/brand/logo-mark-light.svg" alt="" className="w-11" /></span>
          <b className="block text-[17px]">{t("instHero")}</b>
          <p className="mx-auto mb-0 mt-1 max-w-[300px] text-[13px] text-muted">{t("instHeroSub")}</p>
        </div>
        <div className="grid grid-cols-2 gap-[3px] rounded-[14px] bg-[#e6ebf2] p-[3px]" role="group">
          {(["a", "i"] as const).map((k) => (
            <button key={k} onClick={() => setOs(k)} aria-pressed={os === k}
              className={`rounded-[11px] py-2 text-[13px] ${os === k ? "bg-paper font-semibold shadow-[0_2px_6px_-2px_rgba(5,30,57,.25)]" : "text-muted"}`}>{t(k === "a" ? "instAndroid" : "instIphone")}</button>
          ))}
        </div>
        <ol className="m-0 list-none rounded-tile border border-line bg-paper px-3.5 py-1.5">
          {steps.map(([a, b], i) => (
            <li key={a} className="flex items-start gap-3 border-t border-line py-3 first:border-t-0">
              <span className="grid h-[26px] w-[26px] flex-none place-items-center rounded-full bg-navy text-[12.5px] font-bold text-white">{i + 1}</span>
              <span><b className="block text-sm">{t(a)}</b>{b && <span className="text-[12.5px] text-muted">{t(b)}</span>}{i === 0 && <span className="block text-[12.5px] text-muted" dir="ltr">{window.location.host}</span>}</span>
            </li>
          ))}
        </ol>
      </div>
      <div className="flex flex-none gap-2.5 border-t border-line bg-paper px-3.5 pb-4 pt-3">
        {os === "a" && canPromptInstall() && <button onClick={() => { void promptInstall(); onClose(); }} className="flex-1 rounded-ctl bg-gold py-3 text-sm font-semibold text-navy">{t("instNow")}</button>}
        <button onClick={onClose} className="flex-1 rounded-ctl bg-navy py-3 text-sm font-semibold text-white">{t("gotIt")}</button>
      </div>
    </div>
  );
}
