import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/i18n/LanguageContext";
import { Icon } from "@/components/ui/Icon";
import { foldSearch, searchNetwork, type Customer, type TransformerRow } from "@/data/network";
import { FEEDER_COLORS, type Model, type Sel } from "./mapModel";

const fmt = (n: number) => n.toLocaleString("en-US");

/** One box: feeders (on the device), transformers and customers (from the database), every word must match. */
export function MapSearch({ model, onPick }: { model: Model | null; onPick: (s: Sel) => void }) {
  const { t } = useLanguage();
  const [q, setQ] = useState(""), [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ tr: TransformerRow[]; cu: (Customer & { transformer: string | null })[] } | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const words = foldSearch(q).split(" ").filter(Boolean);
    if (!words.length) { setRes(null); setBusy(false); return; }
    setBusy(true); let on = true;
    const id = window.setTimeout(() => {
      searchNetwork(q).then((r) => on && setRes({ tr: r.transformers.slice(0, 6), cu: r.customers.slice(0, 8) })).catch(() => on && setRes({ tr: [], cu: [] })).finally(() => on && setBusy(false));
    }, 300);
    return () => { on = false; window.clearTimeout(id); };
  }, [q]);
  useEffect(() => {
    const out = (e: PointerEvent) => { if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", out); return () => document.removeEventListener("pointerdown", out);
  }, []);
  const words = foldSearch(q).split(" ").filter(Boolean);
  const feeders = model && words.length ? model.data.feeders.filter((f) => words.every((w) => foldSearch(f.name).includes(w))).slice(0, 4) : [];
  const pick = (s: Sel) => { onPick(s); setOpen(false); (document.activeElement as HTMLElement | null)?.blur(); };
  const empty = res && !busy && !feeders.length && !res.tr.length && !res.cu.length;

  return (
    <div ref={wrap} className="relative">
      <label className="flex h-11 items-center gap-2.5 rounded-full border border-line bg-paper px-4 shadow-float focus-within:border-navy-200">
        <Icon name="search" className="h-[17px] w-[17px] flex-none text-navy" />
        <input value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
          onKeyDown={(e) => { if (e.key === "Escape") { setOpen(false); (e.target as HTMLInputElement).blur(); } }}
          placeholder={t("mpSearch")} aria-label={t("mpSearch")} type="search" enterKeyHint="search"
          className="min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden" />
        {busy && <span className="h-4 w-4 flex-none animate-spin rounded-full border-2 border-line border-t-gold" aria-hidden="true" />}
        {q && !busy && <button type="button" onClick={() => { setQ(""); setRes(null); }} aria-label={t("mpClose")} className="grid h-7 w-7 flex-none place-items-center rounded-full bg-paper-2 text-muted"><Icon name="x" className="h-3.5 w-3.5" /></button>}
      </label>
      {open && (feeders.length > 0 || res) && (
        <div className="absolute inset-x-0 top-12 max-h-[min(60vh,420px)] overflow-auto rounded-card border border-line bg-paper py-1.5 shadow-float">
          {feeders.length > 0 && <Head>{t("nbFeeders")}</Head>}
          {feeders.map((f) => (
            <Row key={`f${f.id}`} onClick={() => pick({ kind: "f", id: f.id })} icon={<span className="h-3 w-3 rounded-full" style={{ background: FEEDER_COLORS[(model!.feederIndex.get(f.id) ?? 0) % FEEDER_COLORS.length] }} />}
              title={<bdi>{f.name}</bdi>} sub={`${fmt(model!.byFeeder.get(f.id)?.transformers ?? 0)} ${t("mpTransformers")}`} />
          ))}
          {res && res.tr.length > 0 && <Head>{t("nbTransformers")}</Head>}
          {res?.tr.map((r) => (
            <Row key={`t${r.id}`} onClick={() => pick({ kind: "t", id: r.id })} icon={<Icon name="transformer" className="h-4 w-4 text-gold-700" />}
              title={<bdi dir="ltr">{r.code}</bdi>} sub={<><bdi>{r.feeder_name}</bdi>{r.place ? <> · <bdi>{r.place}</bdi></> : null}</>} />
          ))}
          {res && res.cu.length > 0 && <Head>{t("nbCustomers")}</Head>}
          {res?.cu.map((c) => (
            <Row key={`c${c.id}`} onClick={() => pick({ kind: "c", id: c.id })} icon={<Icon name="house" className="h-4 w-4 text-navy-500" />}
              title={<bdi>{c.name || "—"}</bdi>} sub={<>{c.account_no ? <bdi dir="ltr">{c.account_no}</bdi> : t(c.kind === "regular" ? "mpRegular" : "mpEnc")}</>} />
          ))}
          {empty && <p className="m-0 px-4 py-3 text-[13px] text-muted">{t("mpNoResults")}</p>}
        </div>
      )}
    </div>
  );
}
const Head = ({ children }: { children: React.ReactNode }) => <div className="px-4 pb-1 pt-2 text-[11.5px] font-semibold text-muted">{children}</div>;
function Row({ onClick, icon, title, sub }: { onClick: () => void; icon: React.ReactNode; title: React.ReactNode; sub: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 px-4 py-2 text-start hover:bg-paper-2 focus-visible:bg-paper-2 focus-visible:outline-none">
      <span className="grid h-8 w-8 flex-none place-items-center rounded-[10px] bg-paper-2">{icon}</span>
      <span className="min-w-0 flex-1"><b className="block truncate text-[13.5px] font-semibold">{title}</b><small className="block truncate text-[12px] text-muted">{sub}</small></span>
    </button>
  );
}

/** Choose a feeder: the map flies to it and outlines its area. */
export function FeederMenu({ model, sel, onPick }: { model: Model | null; sel: Sel | null; onPick: (s: Sel | null) => void }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const out = (e: PointerEvent) => { if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", out); return () => document.removeEventListener("pointerdown", out);
  }, []);
  const cur = sel?.kind === "f" ? model?.data.feeders.find((f) => f.id === sel.id) : undefined;
  const color = (id: number) => FEEDER_COLORS[(model?.feederIndex.get(id) ?? 0) % FEEDER_COLORS.length];
  return (
    <div ref={wrap} className="relative">
      <button type="button" disabled={!model} onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className={`flex h-10 max-w-[220px] items-center gap-2 rounded-full border px-3.5 text-[13px] font-semibold shadow-float ${cur ? "border-navy bg-navy text-white" : "border-line bg-paper text-ink"}`}>
        {cur ? <span className="h-2.5 w-2.5 flex-none rounded-full ring-2 ring-white/70" style={{ background: color(cur.id) }} /> : <Icon name="feeder" className="h-4 w-4 flex-none" />}
        <span className="truncate"><bdi>{cur ? cur.name : t("mpAllFeeders")}</bdi></span>
        <Icon name="chevron" className="h-4 w-4 flex-none opacity-70" />
      </button>
      {open && model && (
        <div className="absolute start-0 top-12 z-30 max-h-[min(60vh,440px)] w-[260px] overflow-auto rounded-card border border-line bg-paper py-1.5 shadow-float">
          <button type="button" onClick={() => { onPick(null); setOpen(false); }} className={`flex w-full items-center gap-3 px-4 py-2 text-start text-[13.5px] hover:bg-paper-2 ${!cur ? "font-semibold" : ""}`}>
            <Icon name="feeder" className="h-4 w-4 text-muted" />{t("mpAllFeeders")}
          </button>
          {model.data.feeders.map((f) => {
            const c = model.byFeeder.get(f.id);
            return (
              <button key={f.id} type="button" onClick={() => { onPick({ kind: "f", id: f.id }); setOpen(false); }} aria-current={cur?.id === f.id}
                className={`flex w-full items-center gap-3 px-4 py-2 text-start hover:bg-paper-2 ${cur?.id === f.id ? "bg-paper-2" : ""}`}>
                <span className="h-3 w-3 flex-none rounded-full" style={{ background: color(f.id) }} />
                <span className="min-w-0 flex-1 truncate text-[13.5px]"><bdi>{f.name}</bdi></span>
                <small className="flex-none text-[12px] text-muted">{fmt(c?.transformers ?? 0)}</small>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
