import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import { previewResult, saveResult, type ImportRow, type ResultPreview } from "@/data/hexing";
import { choiceFits, guessColumns, resultRows, resultValues, splitTable, type ColChoice } from "./hexingModel";

type Props = {
  name: string;
  table: string[][];
  remembered: unknown; // the column choice of the last upload
  onSaved: (imp: ImportRow, p: ResultPreview) => void;
  onClose: () => void;
};

// HEXING's result file (phase 22): 1. which column is what (skipped when last time's choice fits),
// 2. what would be saved (the server matches by meter number), then save. The file itself is not uploaded.
export function UploadDialog({ name, table, remembered, onSaved, onClose }: Props) {
  const { t } = useLanguage();
  const { headers, data } = useMemo(() => splitTable(table), [table]);
  const kept = choiceFits(remembered as ColChoice, headers);
  const [c, setC] = useState<ColChoice>(() => (kept ? (remembered as ColChoice) : guessColumns(headers, data)));
  const [step, setStep] = useState<"match" | "check">(kept ? "check" : "match");
  const [p, setP] = useState<ResultPreview | null>(null);
  const [client, setClient] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const values = useMemo(() => resultValues(headers, data, c.result), [headers, data, c.result]);
  const rows = useMemo(() => (c.meter ? resultRows(headers, data, c) : []), [headers, data, c]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [busy, onClose]);

  const msg = (e: unknown) => {
    const m = e instanceof Error ? e.message : "";
    return /fetch|network/i.test(m) ? t("hxNetwork") : /nothing new/i.test(m) ? t("hxUpNothing") : t("hxMakeFailed").replace("{m}", m);
  };

  const check = useCallback(async () => {
    if (!c.meter) return setErr(t("hxUpPickMeter"));
    if (!rows.length) return setErr(t("hxUpEmpty"));
    if (rows.length > 20000) return setErr(t("hxUpTooMany"));
    setStep("check"); setP(null); setErr(null); setBusy(true);
    setClient(crypto.randomUUID()); // a new choice is a new upload
    try { setP(await previewResult(rows)); } catch (e) { setErr(msg(e)); }
    setBusy(false);
  }, [c, rows, t]);

  useEffect(() => { if (kept) void check(); }, []); // once, when last time's choice fits

  const save = async () => {
    if (busy || !p) return;
    setBusy(true); setErr(null);
    try { onSaved(await saveResult(name, client, c, rows), p); }
    catch (e) { setErr(msg(e)); setBusy(false); }
  };

  const up = (k: keyof ColChoice, v: string) => {
    setErr(null);
    setC((x) => {
      if (k !== "result") return { ...x, [k]: v };
      const g = guessColumns(headers, data); // offer the likely "registered" values of the new column
      return { ...x, result: v, ok: v === g.result ? g.ok : resultValues(headers, data, v).map(([s]) => s).filter((s) => g.ok.includes(s)) };
    });
  };
  const toggleOk = (v: string) => setC((x) => ({ ...x, ok: x.ok.includes(v) ? x.ok.filter((y) => y !== v) : [...x.ok, v] }));

  const select = "h-10 w-full rounded-ctl border border-line bg-paper px-3 text-[13.5px] outline-none focus:border-navy-600";
  const mark = (h: string) => (h === c.meter ? "bg-[#e8f0fa]" : h === c.result ? "bg-[#e5f3ea]" : h === c.reason ? "bg-[#fbf1de]" : "");
  const card = (n: number, label: string, tone: string) => (
    <span className={`min-w-[96px] flex-1 rounded-xl px-3 py-2 text-[12px] ${tone}`}><b className="block text-[22px] leading-tight">{n}</b>{label}</span>
  );

  const matchView = (
    <>
      <div className="text-[12px] font-semibold text-muted">{t("hxUpFirstRows")}</div>
      <div dir="ltr" className="overflow-x-auto rounded-[10px] border border-line">
        <table className="w-full border-collapse text-[12px]">
          <thead><tr className="bg-paper-2">{headers.map((h) => <th key={h} className={`whitespace-nowrap border-b border-line px-2 py-1.5 text-start font-semibold ${mark(h)}`}>{h}</th>)}</tr></thead>
          <tbody>{data.slice(0, 4).map((r, i) => <tr key={i}>{headers.map((h, j) => <td key={h} className={`max-w-[180px] truncate whitespace-nowrap border-b border-line px-2 py-1 ${mark(h)}`}>{r[j] ?? ""}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <div className="mt-1 grid gap-2 md:grid-cols-3">
        <label className="text-[12px] font-semibold text-muted">{t("hxUpMeterCol")}
          <select value={c.meter} onChange={(e) => up("meter", e.target.value)} className={`${select} mt-1`} dir="auto">
            <option value="">{t("hxUpNone")}</option>{headers.map((h) => <option key={h} value={h}>{h}</option>)}
          </select></label>
        <label className="text-[12px] font-semibold text-muted">{t("hxUpResultCol")}
          <select value={c.result} onChange={(e) => up("result", e.target.value)} className={`${select} mt-1`} dir="auto">
            {!c.result && <option value="">{t("hxUpNone")}</option>}
            {headers.map((h) => <option key={h} value={h}>{h}</option>)}
            <option value="=ok">{t("hxUpAllOk")}</option><option value="=bad">{t("hxUpAllBad")}</option>
          </select></label>
        <label className="text-[12px] font-semibold text-muted">{t("hxUpReasonCol")}
          <select value={c.reason} onChange={(e) => up("reason", e.target.value)} className={`${select} mt-1`} dir="auto">
            <option value="">{t("hxUpNone")}</option>{headers.map((h) => <option key={h} value={h}>{h}</option>)}
          </select></label>
      </div>
      {values.length > 0 && (
        <>
          <div className="mt-1 text-[12px] font-semibold text-muted">{t("hxUpOkValues")}</div>
          <div className="flex flex-wrap items-center gap-1.5">
            {values.map(([v, n]) => {
              const on = c.ok.includes(v);
              return (
                <button key={v} type="button" onClick={() => toggleOk(v)} aria-pressed={on}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[12.5px] ${on ? "border-ok bg-[#e5f3ea] font-semibold text-ok" : "border-line bg-paper text-ink"}`}>
                  {on && <Icon name="check" className="h-3.5 w-3.5" />}<bdi dir="auto">{v}</bdi><small className="text-muted">({n})</small>
                </button>
              );
            })}
            <small className="text-[12px] text-muted">{t("hxUpOther")}</small>
          </div>
        </>
      )}
      <p className="m-0 mt-1 text-[12.5px] text-muted">{t("hxUpKeep")}</p>
    </>
  );

  const checkView = !p ? (
    <p className="text-sm text-muted">{busy ? t("hxUpChecking") : ""}</p>
  ) : (
    <>
      <div className="flex flex-wrap gap-2">
        {card(p.registered, t("hxUpRegistered"), "bg-[#e5f3ea] text-ok")}
        {card(p.refused, t("hxUpRefused"), "bg-[#fbe9e3] text-bad")}
        {card(p.ignored, t("hxUpIgnored"), "bg-paper-2 text-muted")}
        {p.same > 0 && card(p.same, t("hxUpSame"), "bg-paper-2 text-muted")}
      </div>
      {p.files.map((f) => (
        <div key={f.code} className="flex gap-2.5 rounded-xl bg-[#f1f8f3] p-2.5 text-[13px]">
          <span className="grid h-6 w-6 flex-none place-items-center rounded-full bg-[#d8eedf] text-ok"><Icon name="check" className="h-3.5 w-3.5" /></span>
          <b className="font-semibold">{t("hxUpFrom").replace("{c}", f.code).replace("{a}", String(f.answered)).replace("{t}", String(f.total))}</b>
        </div>
      ))}
      {p.reasons.length > 0 && (
        <>
          <div className="mt-1 text-[12px] font-semibold text-muted">{t("hxUpWhy")}</div>
          {p.reasons.map((r) => (
            <div key={r.message} className="flex items-center gap-2 border-b border-line py-1.5 text-[13px]">
              <span className="grid h-5 w-5 flex-none place-items-center rounded-full bg-[#fbe9e3] text-bad"><Icon name="x" className="h-3 w-3" /></span>
              <span className="min-w-0 flex-1"><bdi dir="auto">{r.message || t("hxUpNoReason")}</bdi></span><b>{r.n}</b>
            </div>
          ))}
        </>
      )}
      {p.not_found.length > 0 && (
        <>
          <div className="mt-1 text-[12px] font-semibold text-muted">{t("hxUpNotFound").replace("{n}", String(p.not_found.length))}</div>
          <div dir="ltr" className="flex flex-wrap gap-1">{p.not_found.map((m) => <span key={m} className="rounded-md border border-line bg-paper-2 px-2 py-0.5 text-[11.5px] tabular-nums">{m}</span>)}</div>
        </>
      )}
      {p.registered + p.refused === 0
        ? <p className="m-0 mt-1 rounded-xl bg-[#fdf6ea] p-2.5 text-[13px] text-[#8a5f13]">{t("hxUpNothing")}</p>
        : <p className="m-0 mt-1 text-[12.5px] text-muted">{t("hxUpNote")}</p>}
    </>
  );

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[rgba(5,30,57,.45)] p-3" role="dialog" aria-modal="true" aria-label={t("hxUpload")}
      onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="flex max-h-[92vh] w-full max-w-[720px] flex-col overflow-hidden rounded-[20px] bg-paper shadow-float">
        <div className="flex items-center gap-3 border-b border-line px-5 py-4">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gold-50 text-[#8a5f13]"><Icon name="upload" className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1"><b className="block text-[17px]">{t("hxUpload")}</b>
            <small className="text-[12.5px] text-muted">{step === "match" ? t("hxUpStep1") : t("hxUpStep2")}</small></span>
          <button type="button" onClick={onClose} disabled={busy} aria-label={t("ifClose")} className="grid h-8 w-8 place-items-center rounded-full bg-paper-3"><Icon name="x" className="h-4 w-4" /></button>
        </div>
        <div className="flex flex-col gap-2 overflow-y-auto px-5 py-4">
          <div className="flex items-center gap-2 rounded-[10px] border border-line bg-paper-2 px-3 py-2 text-[13px]">
            <Icon name="file" className="h-4 w-4 text-muted" /><bdi dir="ltr" className="min-w-0 flex-1 truncate font-semibold">{name}</bdi>
            <span className="text-muted">{t("hxUpRows").replace("{n}", String(data.length))}</span>
          </div>
          {step === "match" ? matchView : checkView}
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3">
          {err && <p className="m-0 w-full text-[12.5px] text-bad" role="alert">{err}</p>}
          {step === "match" ? (
            <>
              <button type="button" onClick={() => void check()} disabled={busy}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-ctl bg-gold px-5 py-2.5 text-sm font-semibold text-navy disabled:opacity-50 md:flex-none">{t("hxUpNext")}</button>
              <button type="button" onClick={onClose} className="rounded-ctl border border-line px-4 py-2.5 text-sm">{t("cancel")}</button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => void save()} disabled={busy || !p || p.registered + p.refused === 0}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-ctl bg-gold px-5 py-2.5 text-sm font-semibold text-navy disabled:opacity-50 md:flex-none">
                <Icon name="check" className="h-[18px] w-[18px]" />{busy && p ? t("hxUpSaving") : t("hxUpSave")}
              </button>
              <button type="button" onClick={() => { setStep("match"); setErr(null); }} disabled={busy} className="rounded-ctl border border-line px-4 py-2.5 text-sm">{kept ? t("hxUpChangeCols") : t("hxUpBack")}</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
