import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import { fmtDateTime } from "@/lib/dates";
import { makeXlsx, saveFile } from "@/lib/xlsx";
import { batchSerials, STOCK_KINDS, undoStockBatch, type StockBatch, type StockKind } from "@/data/stock";
import { Chip } from "@/pages/meters/meterBits";
import { fill, KIND_ICON, serverKey } from "./stockModel";

const KIND_CLS: Record<StockKind, string> = {
  receive: "bg-[#e5f3ea] text-ok", issue: "bg-[#e8f0fa] text-[#1d5a9c]", return: "bg-[#fbf1de] text-[#8a5f13]", damage: "bg-[#fbe9e3] text-bad",
};
const PAGE = 100;

// The movements (phase 27): every batch SM-0001… newest first; export its meters; undo with a reason (admin, planner).
export function MovesView({ batches, names, canAct, onUndone }: { batches: StockBatch[]; names: Record<string, string>; canAct: boolean; onUndone: (msg: string) => void }) {
  const { t } = useLanguage();
  const [kind, setKind] = useState<StockKind | "">("");
  const [limit, setLimit] = useState(PAGE);
  const [undo, setUndo] = useState<StockBatch | null>(null);
  const rows = batches.filter((b) => !kind || b.kind === kind);
  const by = (id: string | null) => (id && names[id]) || "—";

  const exportBatch = async (b: StockBatch) => {
    const list = await batchSerials(b.id).catch(() => null);
    if (!list) return onUndone(t("hxNetwork"));
    saveFile(makeXlsx([{ name: b.code, rows: [[t("skColMeter")], ...list.map((s) => [s])] }]), `${b.code}.xlsx`);
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label={t("skMvKind")}>
        {(["", ...STOCK_KINDS] as (StockKind | "")[]).map((k) => (
          <button key={k || "all"} type="button" onClick={() => { setKind(k); setLimit(PAGE); }} aria-pressed={kind === k}
            className={`rounded-full px-3 py-1.5 text-[12.5px] ${kind === k ? "bg-navy font-semibold text-white" : "border border-line bg-paper"}`}>
            {k ? t(`skK_${k}`) : t("skAllKinds")}
          </button>
        ))}
      </div>
      {!rows.length ? <p className="rounded-card border border-line bg-paper p-6 text-center text-sm text-muted">{t("skMvNone")}</p> : (
        <div className="flex flex-col gap-2">
          {rows.slice(0, limit).map((b) => (
            <div key={b.id} className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-tile border border-line bg-paper px-3 py-2.5 ${b.undone_at ? "opacity-70" : ""}`}>
              <b className="text-[14px]"><bdi>{b.code}</bdi></b>
              <Chip cls={KIND_CLS[b.kind]} icon={KIND_ICON[b.kind]} text={t(`skK_${b.kind}`)} />
              {b.team && <span className="text-[13px] font-semibold"><bdi>{b.team}</bdi></span>}
              <span className="text-[13px] tabular-nums">{fill(t("skCount"), { n: b.meter_count })}</span>
              <span className="min-w-0 flex-1 text-[12.5px] text-muted">{b.note && <bdi dir="auto">«{b.note}»</bdi>}</span>
              <small className="text-[12px] text-muted"><bdi>{by(b.by_user)} · {fmtDateTime(b.at)}</bdi></small>
              <span className="flex gap-1.5">
                <button type="button" onClick={() => void exportBatch(b)} title={t("skMvXl")} aria-label={t("skMvXl")} className="grid h-8 w-8 place-items-center rounded-ctl border border-line text-navy"><Icon name="download" className="h-4 w-4" /></button>
                {canAct && !b.undone_at && <button type="button" onClick={() => setUndo(b)} className="inline-flex h-8 items-center gap-1 rounded-ctl border border-line px-2.5 text-[12.5px] font-semibold text-navy"><Icon name="undo" className="h-4 w-4" />{t("skUndo")}</button>}
              </span>
              {b.undone_at && (
                <p className="m-0 w-full text-[12px] text-warn"><b>{t("skUndone")}</b> · <bdi dir="auto">«{b.undo_reason}»</bdi> · <bdi>{by(b.undone_by)} · {fmtDateTime(b.undone_at)}</bdi></p>
              )}
            </div>
          ))}
          {rows.length > limit && <button type="button" onClick={() => setLimit((n) => n + PAGE)} className="self-center rounded-ctl border border-line px-4 py-2 text-[13px] font-semibold text-navy">{fill(t("skMore"), { n: rows.length - limit })}</button>}
        </div>
      )}
      {undo && <UndoDialog batch={undo} onClose={() => setUndo(null)} onDone={(b) => { setUndo(null); onUndone(fill(t("skUndoneMsg"), { code: b.code })); }} />}
    </div>
  );
}

function UndoDialog({ batch, onClose, onDone }: { batch: StockBatch; onClose: () => void; onDone: (b: StockBatch) => void }) {
  const { t } = useLanguage();
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [busy, onClose]);
  const go = async () => {
    if (busy) return;
    if (!why.trim()) return setErr(t("skNeedReason"));
    setBusy(true); setErr(null);
    try { onDone(await undoStockBatch(batch.id, why)); }
    catch (e) {
      const s = e instanceof Error ? e.message : "";
      const k = serverKey(s);
      setErr(/fetch|network/i.test(s) ? t("hxNetwork") : k ? t(k) : fill(t("hxMakeFailed"), { m: s })); setBusy(false);
    }
  };
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[rgba(5,30,57,.45)] p-3" role="dialog" aria-modal="true" aria-label={fill(t("skUndoT"), { code: batch.code })}
      onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="w-full max-w-[440px] overflow-hidden rounded-[20px] bg-paper shadow-float">
        <div className="flex items-center gap-3 border-b border-line px-5 py-4">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#fbf1de] text-warn"><Icon name="undo" className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1"><b className="block text-[17px]">{fill(t("skUndoT"), { code: batch.code })}</b>
            <small className="text-[12.5px] text-muted">{t(`skK_${batch.kind}`)}{batch.team ? ` · ${batch.team}` : ""} · {fill(t("skCount"), { n: batch.meter_count })}</small></span>
          <button type="button" onClick={onClose} disabled={busy} aria-label={t("ifClose")} className="grid h-8 w-8 place-items-center rounded-full bg-paper-3"><Icon name="x" className="h-4 w-4" /></button>
        </div>
        <div className="px-5 py-4">
          <label className="block"><span className="mb-1 block text-[12px] font-semibold text-muted">{t("skUndoWhy")}</span>
            <textarea value={why} onChange={(e) => { setWhy(e.target.value); setErr(null); }} rows={2} maxLength={500} dir="auto" autoFocus
              className="w-full rounded-ctl border border-line bg-paper px-3 py-2 text-[14px] outline-none focus:border-navy-600" /></label>
          <p className="m-0 mt-1 text-[12.5px] text-muted">{t("skUndoTip")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3">
          {err && <p className="m-0 w-full text-[12.5px] text-bad" role="alert">{err}</p>}
          <button type="button" onClick={() => void go()} disabled={busy} className="inline-flex flex-1 items-center justify-center gap-2 rounded-ctl bg-navy px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50 md:flex-none">
            <Icon name="undo" className="h-[18px] w-[18px]" />{t("skUndoGo")}
          </button>
          <button type="button" onClick={onClose} disabled={busy} className="rounded-ctl border border-line px-4 py-2.5 text-sm">{t("cancel")}</button>
        </div>
      </div>
    </div>
  );
}
