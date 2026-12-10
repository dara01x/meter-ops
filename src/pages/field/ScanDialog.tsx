import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import { startScan, type ScanHandle } from "@/lib/barcode";
import { digits } from "@/data/install";

// Scan the new meter's barcode: the camera reads it by itself; the number is shown large to confirm.
export function ScanDialog({ onUse, onClose }: { onUse: (serial: string) => void; onClose: () => void }) {
  const { t } = useLanguage();
  const video = useRef<HTMLVideoElement>(null);
  const handle = useRef<ScanHandle | null>(null);
  const [got, setGot] = useState<string | null>(null);
  const [err, setErr] = useState<"denied" | "fail" | null>(null);
  const [torch, setTorch] = useState(false);
  const [canTorch, setCanTorch] = useState(false);
  const run = useRef(0);

  const begin = () => {
    const id = ++run.current;
    setGot(null); setErr(null);
    if (!video.current) return;
    startScan(video.current, (txt) => {
      if (id !== run.current) return;
      const d = digits(txt); const v = d.length >= 5 ? d : txt.trim();
      navigator.vibrate?.(60); handle.current?.stop(); setGot(v);
    }, (e) => { if (id === run.current) setErr((e as { name?: string })?.name === "NotAllowedError" ? "denied" : "fail"); })
      .then((h) => { if (id !== run.current) { h.stop(); return; } handle.current = h; setCanTorch(h.canTorch); })
      .catch((e) => { if (id === run.current) setErr((e as { name?: string })?.name === "NotAllowedError" ? "denied" : "fail"); });
  };
  useEffect(() => { begin(); return () => { run.current++; handle.current?.stop(); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-[#0b0f14] text-white" role="dialog" aria-modal="true" aria-label={t("ifScanTitle")}>
      <div className="relative flex-1 overflow-hidden">
        <video ref={video} className="absolute inset-0 h-full w-full object-cover" muted playsInline />
        <div className="absolute inset-x-0 top-0 z-10 flex items-center gap-2.5 p-3.5" style={{ paddingTop: "max(14px, env(safe-area-inset-top))" }}>
          <button onClick={onClose} aria-label={t("ifClose")} className="grid h-10 w-10 place-items-center rounded-full bg-white/15"><Icon name="x" className="h-[18px] w-[18px]" /></button>
          <b className="flex-1 text-[15px]">{t("ifScanTitle")}</b>
          {canTorch && (
            <button onClick={async () => setTorch(await handle.current!.torch(!torch))} aria-pressed={torch} aria-label={t("ifTorch")}
              className={`grid h-10 w-10 place-items-center rounded-full ${torch ? "bg-gold text-navy" : "bg-white/15"}`}><Icon name="flash" className="h-[18px] w-[18px]" /></button>
          )}
        </div>
        {!got && !err && (
          <>
            <div className="pointer-events-none absolute left-1/2 top-1/2 h-24 w-[min(80vw,300px)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border-[3px] border-gold shadow-[0_0_0_2000px_rgba(0,0,0,.45)]">
              <span className="absolute inset-x-[8%] top-1/2 h-0.5 bg-[#ff5a4e] shadow-[0_0_10px_#ff5a4e] motion-safe:animate-pulse" />
            </div>
            <p className="absolute inset-x-0 top-[calc(50%+72px)] m-0 text-center text-[13px] text-[#e6ecf2]">{t("ifScanHint")}</p>
          </>
        )}
        {err && (
          <div className="absolute inset-x-4 top-1/3 rounded-card bg-paper p-4 text-center text-ink">
            <Icon name="alert" className="mx-auto mb-2 h-7 w-7 text-bad" />
            <p className="m-0 text-sm">{t(err === "denied" ? "ifScanDenied" : "ifScanFail")}</p>
            <button onClick={onClose} className="mt-3 rounded-ctl bg-navy px-4 py-2.5 text-sm font-semibold text-white">{t("ifScanType")}</button>
          </div>
        )}
        {got && (
          <div className="absolute inset-x-3.5 bottom-3.5 rounded-[18px] bg-paper p-3.5 text-ink shadow-float" style={{ marginBottom: "env(safe-area-inset-bottom)" }}>
            <div className="flex items-center gap-2.5">
              <span className="grid h-[38px] w-[38px] flex-none place-items-center rounded-xl bg-ok/10 text-ok"><Icon name="check" className="h-5 w-5" /></span>
              <span className="min-w-0"><small className="block text-[12px] text-muted">{t("ifScanGot")}</small><b className="block break-all text-[20px] tracking-wide" dir="ltr">{got}</b></span>
            </div>
            <div className="mt-3 grid grid-cols-[1fr_1.4fr] gap-2">
              <button onClick={begin} className="rounded-ctl border border-line py-2.5 text-[13.5px] font-semibold">{t("ifScanAgain")}</button>
              <button onClick={() => onUse(got)} className="rounded-ctl bg-navy py-2.5 text-[13.5px] font-semibold text-white">{t("ifScanUse")}</button>
            </div>
          </div>
        )}
      </div>
      {!got && !err && <button onClick={onClose} className="py-3.5 text-center text-[13px] text-[#cfd8e2] underline" style={{ paddingBottom: "max(14px, env(safe-area-inset-bottom))" }}>{t("ifScanType")}</button>}
    </div>
  );
}
