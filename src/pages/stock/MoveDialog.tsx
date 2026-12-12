import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import { readSheet } from "@/lib/readSheet";
import { STOCK_KINDS, stockCheck, stockMove, type StockBatch, type StockCheckRow, type StockKind } from "@/data/stock";
import { ScanDialog } from "@/pages/field/ScanDialog";
import { fill, KIND_ICON, serverKey, parseSerials, sheetSerials, whyText } from "./stockModel";

type Props = { teams: string[]; first?: StockKind; onClose: () => void; onSaved: (b: StockBatch) => void };

// A new movement (phase 27): the kind, the team (issue), the meter numbers (typed, pasted, a range, scanned or from an
// Excel file), the check of every number, a note (a reason for return and damage), then save. Only numbers that pass
// are saved; the others stay in the box to correct.
export function MoveDialog({ teams, first = "receive", onClose, onSaved }: Props) {
  const { t } = useLanguage();
  const [kind, setKind] = useState<StockKind>(first);
  const [team, setTeam] = useState("");
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [check, setCheck] = useState<{ key: string; rows: StockCheckRow[] } | null>(null);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [tick, setTick] = useState(0); // "check again" after a failed check
  const [scan, setScan] = useState(0); // >0: the scanner is open (a new number each time)
  const [client, setClient] = useState(() => crypto.randomUUID()); // a double click or a retry saves one movement
  const pick = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  const parsed = useMemo(() => parseSerials(text), [text]);
  const needTeam = kind === "issue";
  const needReason = kind === "return" || kind === "damage";
  const key = `${kind}|${needTeam ? team : ""}|${parsed.serials.join(",")}`;
  const ready = !!parsed.serials.length && !parsed.tooMany && (!needTeam || !!team);
  const fresh = check?.key === key ? check.rows : null;
  const ok = fresh?.filter((r) => r.ok) ?? [];
  const bad = fresh?.filter((r) => !r.ok) ?? [];

  const netMsg = (e: unknown) => {
    const s = e instanceof Error ? e.message : "";
    const k = serverKey(s);
    return /fetch|network/i.test(s) ? t("hxNetwork") : k ? t(k) : fill(t("hxMakeFailed"), { m: s });
  };

  // Check the numbers shortly after each change.
  useEffect(() => {
    if (!ready || check?.key === key) return;
    let live = true;
    const id = setTimeout(async () => {
      setChecking(true);
      try { const rows = await stockCheck(kind, needTeam ? team : null, parsed.serials); if (live) { setCheck({ key, rows }); setErr(null); } }
      catch (e) { if (live) setErr(netMsg(e)); }
      finally { if (live) setChecking(false); }
    }, 500);
    return () => { live = false; clearTimeout(id); };
  }, [key, ready, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy && !scan) onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [busy, scan, onClose]);

  const addNumbers = (list: string[]) => setText((x) => {
    const have = new Set(parseSerials(x).serials);
    const more = list.filter((s) => !have.has(s));
    return more.length ? (x.trim() ? `${x.replace(/\s+$/, "")}\n` : "") + more.join("\n") : x;
  });
  const paste = async () => {
    try { const s = await navigator.clipboard.readText(); if (s.trim()) addNumbers(parseSerials(s).serials); }
    catch { setInfo(t("skPasteFail")); box.current?.focus(); }
  };
  const fromFile = async (file: File | undefined) => {
    if (pick.current) pick.current.value = "";
    if (!file) return;
    try {
      const list = sheetSerials(await readSheet(file));
      if (!list.length) return setInfo(t("skXlNone"));
      addNumbers(list); setInfo(fill(t("skXlAdded"), { n: list.length }));
    } catch (e) { setInfo(t(e instanceof Error && e.message === "old-xls" ? "hxUpOldXls" : "hxUpReadFailed")); }
  };

  const save = async () => {
    if (busy) return;
    if (needTeam && !team) return setErr(t("skTeamPick"));
    if (needReason && !note.trim()) return setErr(t("skNeedReason"));
    if (!fresh || !ok.length) return setErr(t("skNothing"));
    setBusy(true); setErr(null);
    try {
      const b = await stockMove(kind, needTeam ? team : null, ok.map((r) => r.serial), note, client);
      const left = bad.map((r) => r.serial);
      if (left.length) {
        // Keep the numbers that were not moved, to correct; a new movement gets a new id.
        setText(left.join("\n")); setCheck(null); setClient(crypto.randomUUID()); setBusy(false);
        setInfo(`${fill(t("skSaved"), { code: b.code, n: b.meter_count })} ${fill(t("skLeftKept"), { n: left.length })}`);
        onSaved(b);
        return;
      }
      onSaved(b); onClose();
    } catch (e) { setErr(netMsg(e)); setBusy(false); }
  };

  const tool = "inline-flex items-center gap-1.5 rounded-ctl border border-line bg-paper px-3 py-1.5 text-[12.5px] font-semibold text-navy";
  const saveText = fill(t(`skSave_${kind}`), { n: ok.length, team });
  const shown = bad.slice(0, 60);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[rgba(5,30,57,.45)] md:p-3" role="dialog" aria-modal="true" aria-label={t("skNew")}
      onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="flex h-full w-full flex-col overflow-hidden bg-paper shadow-float md:h-auto md:max-h-[94vh] md:max-w-[620px] md:rounded-[20px]">
        <div className="flex items-center gap-3 border-b border-line px-5 py-4" style={{ paddingTop: "max(16px, env(safe-area-inset-top))" }}>
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gold-50 text-gold"><Icon name="stock" className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1"><b className="block text-[17px]">{t("skNew")}</b><small className="text-[12.5px] text-muted">{t("skNewS")}</small></span>
          <button type="button" onClick={onClose} disabled={busy} aria-label={t("ifClose")} className="grid h-8 w-8 place-items-center rounded-full bg-paper-3"><Icon name="x" className="h-4 w-4" /></button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4" role="radiogroup" aria-label={t("skMvKind")}>
            {STOCK_KINDS.map((k) => (
              <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => { setKind(k); setErr(null); }}
                className={`flex items-center justify-center gap-1.5 rounded-xl border-[1.5px] px-2 py-2.5 text-[12.5px] font-semibold ${kind === k ? "border-navy bg-navy text-white" : "border-line bg-paper text-ink"}`}>
                <Icon name={KIND_ICON[k] as never} className="h-4 w-4 flex-none" />{t(`skKL_${k}`)}
              </button>
            ))}
          </div>

          {needTeam && (
            <label className="mt-3 block">
              <span className="mb-1 block text-[12px] font-semibold text-muted">{t("skTeamL")}</span>
              <select value={team} onChange={(e) => { setTeam(e.target.value); setErr(null); }} className="h-11 w-full rounded-ctl border border-line bg-paper px-3 text-[14px] outline-none focus:border-navy-600">
                <option value="">{t("skTeamPick")}</option>
                {teams.map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
            </label>
          )}

          <label className="mt-3 block">
            <span className="mb-1 flex items-center justify-between text-[12px] font-semibold text-muted">
              {t("skSerL")}{parsed.serials.length > 0 && <span className="tabular-nums">{fill(t("skCount"), { n: parsed.serials.length })}</span>}
            </span>
            <textarea ref={box} value={text} onChange={(e) => { setText(e.target.value); setInfo(null); }} rows={5} dir="ltr" spellCheck={false}
              className="w-full rounded-ctl border border-line bg-paper px-3 py-2 font-mono text-[13.5px] outline-none focus:border-navy-600" />
          </label>
          <small className="block text-[12px] text-muted">{t("skSerHint")}</small>
          {parsed.tooMany && <p className="m-0 mt-1 text-[12.5px] text-bad" role="alert">{t("skTooMany")}</p>}
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button type="button" className={tool} onClick={() => setScan(1)}><Icon name="scan" className="h-4 w-4" />{t("skScan")}</button>
            <button type="button" className={tool} onClick={() => void paste()}><Icon name="file" className="h-4 w-4" />{t("skPaste")}</button>
            <button type="button" className={tool} onClick={() => pick.current?.click()}><Icon name="upload" className="h-4 w-4" />{t("skFromXl")}</button>
            <input ref={pick} type="file" accept=".xlsx,.csv" hidden onChange={(e) => void fromFile(e.target.files?.[0])} />
          </div>
          {info && <p className="m-0 mt-2 rounded-xl bg-paper-2 px-3 py-2 text-[12.5px]">{info}</p>}

          {ready && (
            <>
              <div className="mb-1.5 mt-4 text-[12px] font-semibold text-muted">{t("skResT")}</div>
              {!fresh ? (
                <p className="m-0 text-[13px] text-muted">{checking ? t("skChecking") : err
                  ? <button type="button" onClick={() => { setErr(null); setTick((n) => n + 1); }} className="font-semibold text-navy underline">{t("skCheckAgain")}</button> : "…"}</p>
              ) : (
                <div className="rounded-xl border border-line">
                  <div className="flex flex-wrap items-center gap-2 px-3 py-2">
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-semibold ${ok.length ? "bg-[#e5f3ea] text-ok" : "bg-paper-3 text-muted"}`}><Icon name="check" className="h-3 w-3" />{fill(t("skReady"), { n: ok.length })}</span>
                    {bad.length > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-[#fbe9e3] px-2 py-0.5 text-[12px] font-semibold text-bad"><Icon name="alert" className="h-3 w-3" />{fill(t("skNotReady"), { n: bad.length })}</span>}
                    {checking && <small className="text-[11.5px] text-muted">{t("skChecking")}</small>}
                  </div>
                  {shown.length > 0 && (
                    <ul className="m-0 max-h-44 list-none overflow-y-auto border-t border-line p-0">
                      {shown.map((r) => { const [k, v] = whyText(r); return (
                        <li key={r.serial} className="flex items-center gap-2 border-b border-line px-3 py-1.5 text-[12.5px] last:border-b-0">
                          <b className="font-mono font-semibold" dir="ltr">{r.serial}</b><span className="text-muted"><bdi>{fill(t(k), v)}</bdi></span>
                        </li>
                      ); })}
                      {bad.length > shown.length && <li className="px-3 py-1.5 text-[12px] text-muted">{fill(t("skAttMore"), { n: bad.length - shown.length })}</li>}
                    </ul>
                  )}
                </div>
              )}
            </>
          )}

          <label className="mt-3 block">
            <span className="mb-1 block text-[12px] font-semibold text-muted">{needReason ? t("skReasonL") : t("skNoteL")}</span>
            <input value={note} onChange={(e) => { setNote(e.target.value); setErr(null); }} maxLength={500} dir="auto"
              className="h-11 w-full rounded-ctl border border-line bg-paper px-3 text-[14px] outline-none focus:border-navy-600" />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3" style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}>
          {err && <p className="m-0 w-full text-[12.5px] text-bad" role="alert">{err}</p>}
          <button type="button" onClick={() => void save()} disabled={busy || !ok.length || checking}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-ctl bg-navy px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
            <Icon name={KIND_ICON[kind] as never} className="h-[18px] w-[18px]" />{needTeam && !team ? t("skTeamPick") : saveText}
          </button>
          <button type="button" onClick={onClose} disabled={busy} className="rounded-ctl border border-line px-4 py-2.5 text-sm">{t("cancel")}</button>
          {fresh && bad.length > 0 && ok.length > 0 && <p className="m-0 w-full text-[12px] text-muted">{t("skSkip")}</p>}
        </div>
      </div>
      {scan > 0 && (
        <ScanDialog key={scan} onClose={() => setScan(0)} onUse={(s) => { addNumbers(parseSerials(s).serials); setScan((n) => n + 1); }} />
      )}
    </div>
  );
}
