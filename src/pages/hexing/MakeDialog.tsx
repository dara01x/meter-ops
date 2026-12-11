import { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import { HEXING_COLUMNS, fileName, type FileDetail, type ReadyMeter } from "@/data/hexing";
import { precheck } from "./hexingModel";

type Props = {
  meters: ReadyMeter[];
  make: (ids: string[], client: string) => Promise<FileDetail>;
  onMade: (d: FileDetail) => void;
  onStale: () => void;
  onClose: () => void;
};

// The check before making a file: how many, which teams, what to know. The server checks again.
export function MakeDialog({ meters, make, onMade, onStale, onClose }: Props) {
  const { t, lang } = useLanguage();
  const [client] = useState(() => crypto.randomUUID()); // one id per dialog: a double click or a retry makes one file
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const c = useMemo(() => precheck(meters), [meters]);
  const blocked = c.noSerial.length > 0 || c.repeated.length > 0;
  const sep = lang === "ar" ? "، " : ", ";

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [busy, onClose]);

  const go = async () => {
    if (busy || blocked) return;
    setBusy(true); setErr(null);
    try { onMade(await make(meters.map((m) => m.id), client)); }
    catch (e) {
      const m = e instanceof Error ? e.message : "";
      if (/not ready any more/i.test(m)) return onStale();
      setErr(/fetch|network/i.test(m) ? t("hxNetwork") : t("hxMakeFailed").replace("{m}", m));
      setBusy(false);
    }
  };

  const row = (warn: boolean, title: string, sub?: string) => (
    <div className={`flex gap-2.5 rounded-xl p-2.5 ${warn ? "bg-[#fdf6ea]" : "bg-[#f1f8f3]"}`}>
      <span className={`grid h-6 w-6 flex-none place-items-center rounded-full ${warn ? "bg-[#fbe7c2] text-[#8a5f13]" : "bg-[#d8eedf] text-ok"}`}><Icon name={warn ? "alert" : "check"} className="h-3.5 w-3.5" /></span>
      <span className="min-w-0 text-[13px]"><b className="block font-semibold">{title}</b>{sub && <small className="block text-[12px] text-muted"><bdi>{sub}</bdi></small>}</span>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[rgba(5,30,57,.45)] p-3" role="dialog" aria-modal="true" aria-label={t("hxNewFile")}
      onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="flex max-h-[92vh] w-full max-w-[540px] flex-col overflow-hidden rounded-[20px] bg-paper shadow-float">
        <div className="flex items-center gap-3 border-b border-line px-5 py-4">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gold-50 text-[#8a5f13]"><Icon name="hexing" className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1"><b className="block text-[17px]">{t("hxNewFile")}</b>
            <small className="text-[12.5px] text-muted">{t("hxMetersN").replace("{n}", String(meters.length))} · {c.teams.map(([x, n]) => `${x} (${n})`).join(sep)}</small></span>
          <button type="button" onClick={onClose} disabled={busy} aria-label={t("ifClose")} className="grid h-8 w-8 place-items-center rounded-full bg-paper-3"><Icon name="x" className="h-4 w-4" /></button>
        </div>
        <div className="flex flex-col gap-2 overflow-y-auto px-5 py-4">
          <div className="text-[12px] font-semibold text-muted">{t("hxCheckT")}</div>
          {row(false, t("hxCheckReady"))}
          {c.noSerial.length > 0 ? row(true, t("hxCheckNoSerial"), c.noSerial.join(sep)) : c.repeated.length > 0 ? row(true, t("hxCheckRepeated"), c.repeated.join(sep)) : row(false, t("hxCheckSerials"))}
          {c.changed.length > 0 && row(true, t("hxCheckChanged").replace("{n}", String(c.changed.length)), c.changed.join(sep))}
          <div className="mt-2 text-[12px] font-semibold text-muted">{t("hxFileName")}</div>
          <div dir="ltr" className="rounded-[10px] border border-line bg-paper-2 px-3 py-2 text-[13px]">{fileName({ code: "HX-…", made_at: new Date().toISOString() })}</div>
          <div className="mt-2 text-[12px] font-semibold text-muted">{t("hxColumns").replace("{n}", String(HEXING_COLUMNS.length))}</div>
          <div dir="ltr" className="flex flex-wrap gap-1">{HEXING_COLUMNS.map(([k, h]) => <span key={k} className="rounded-md border border-line bg-paper-2 px-2 py-0.5 text-[11.5px]">{h}</span>)}</div>
          <p className="m-0 mt-2 text-[12.5px] text-muted">{t("hxAfterMake")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3">
          {err && <p className="m-0 w-full text-[12.5px] text-bad" role="alert">{err}</p>}
          <button type="button" onClick={() => void go()} disabled={busy || blocked}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-ctl bg-gold px-5 py-2.5 text-sm font-semibold text-navy disabled:opacity-50 md:flex-none">
            <Icon name="download" className="h-[18px] w-[18px]" />{busy ? t("hxMaking") : t("hxMakeGo")}
          </button>
          <button type="button" onClick={onClose} disabled={busy} className="rounded-ctl border border-line px-4 py-2.5 text-sm">{t("cancel")}</button>
        </div>
      </div>
    </div>
  );
}
