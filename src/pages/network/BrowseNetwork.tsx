import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import { mapLink } from "@/lib/location";
import {
  getFeeder, getTransformer, listCustomers, listFeederTransformers, listFeeders, searchNetwork,
  type Customer, type CustomerKind, type TransformerRow,
} from "@/data/network";

// Browse the network (phase 7): feeders → a feeder's transformers → a transformer and its customers, and one search.
// Each step lives in the address (?tab=browse&f=…&t=…&q=…), so Back works and links can be shared.

const fmt = (n: number) => n.toLocaleString("en-US");
const card = "rounded-[18px] border border-line bg-paper shadow-card";

export function BrowseNetwork() {
  const { t } = useLanguage();
  const [sp, setSp] = useSearchParams();
  const f = Number(sp.get("f")) || null, tr = Number(sp.get("t")) || null, q = sp.get("q") ?? "";
  const [typed, setTyped] = useState(q);
  useEffect(() => setTyped(q), [q]);
  const go = (p: Record<string, string | number | null>) => {
    const n = new URLSearchParams({ tab: "browse" });
    for (const [k, v] of Object.entries(p)) if (v !== null && v !== "") n.set(k, String(v));
    setSp(n);
  };
  // Search after a short pause in typing; an empty box goes back to where the person was.
  useEffect(() => {
    const id = setTimeout(() => { if (typed.trim() !== q) go(typed.trim() ? { q: typed.trim() } : { f, t: tr }); }, 400);
    return () => clearTimeout(id);
  }, [typed]);

  return (
    <div>
      <label className="mb-3.5 flex items-center gap-2.5 rounded-[14px] border border-line bg-paper px-3.5 py-2.5 shadow-card">
        <Icon name="search" className="h-[18px] w-[18px] flex-none text-muted" />
        <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t("nbSearch")} aria-label={t("nbSearch")}
          className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
        {typed && <button onClick={() => setTyped("")} aria-label={t("cancel")} className="grid h-6 w-6 place-items-center rounded-full bg-paper-2"><Icon name="x" className="h-3 w-3" /></button>}
      </label>
      {q ? <SearchResults q={q} go={go} /> : tr ? <TransformerView id={tr} go={go} /> : f ? <FeederView id={f} go={go} /> : <Feeders go={go} />}
    </div>
  );
}

type Go = (p: Record<string, string | number | null>) => void;

function Crumbs({ parts }: { parts: [string, (() => void) | null][] }) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-1.5 text-[13px] text-muted">
      {parts.map(([label, onClick], i) => (
        <span key={i} className="flex items-center gap-1.5">
          {i > 0 && <span className="opacity-50">›</span>}
          {onClick ? <button onClick={onClick} className="font-semibold text-[#2563a8] hover:underline"><bdi>{label}</bdi></button> : <b className="text-ink"><bdi>{label}</bdi></b>}
        </span>
      ))}
    </div>
  );
}
const Loading = () => { const { t } = useLanguage(); return <p className="p-2 text-sm text-muted">{t("loading")}</p>; };
const Failed = () => { const { t } = useLanguage(); return <p className="p-2 text-sm text-bad">{t("nwLoadFailed")}</p>; };
const CheckPill = () => { const { t } = useLanguage(); return <span className="whitespace-nowrap rounded-full bg-[#fbe9e3] px-2 py-0.5 text-[11px] font-semibold text-[#a4402c]">{t("nwToCheck")}</span>; };
const KindPill = ({ k }: { k: Customer["kind"] }) => { const { t } = useLanguage(); return <span className={`flex-none whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${k === "regular" ? "bg-[#e7f0fa] text-[#2563a8]" : "bg-[#fbe9e3] text-[#a4402c]"}`}>{t(k === "regular" ? "nbRegular" : "nbEnc")}</span>; };
const StatePill = ({ s }: { s: string | null }) => s ? <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${s.includes("غير") ? "bg-[#fbf1de] text-[#8a5f13]" : "bg-[#e5f3ea] text-[#2c8650]"}`}><bdi>{s}</bdi></span> : <span className="text-muted">—</span>;

function useLoad<T>(load: () => Promise<T>, deps: unknown[]): { data: T | null; failed: boolean } {
  const [data, setData] = useState<T | null>(null); const [failed, setFailed] = useState(false);
  useEffect(() => { let on = true; setData(null); setFailed(false); load().then((d) => on && setData(d)).catch(() => on && setFailed(true)); return () => { on = false; }; }, deps);
  return { data, failed };
}

function Feeders({ go }: { go: Go }) {
  const { t } = useLanguage();
  const { data, failed } = useLoad(listFeeders, []);
  if (failed) return <Failed />; if (!data) return <Loading />;
  return (
    <>
      <Crumbs parts={[[`${data[0]?.area ?? ""} · ${fmt(data.length)} ${t("nwFeeders")}`, null]]} />
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
        {data.map((f) => (
          <button key={f.id} onClick={() => go({ f: f.id })} className={`${card} flex flex-col gap-1.5 p-3.5 text-start hover:border-[#c5d1de]`}>
            <span className="flex items-center gap-2.5">
              <span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[11px] bg-[#e2f4f1] text-[#0f8077]"><Icon name="feeder" className="h-[17px] w-[17px]" /></span>
              <b className="min-w-0 flex-1 truncate text-[14.5px]"><bdi>{f.name}</bdi></b>
              {f.needs_check && <CheckPill />}
            </span>
            <span className="flex gap-3.5 text-[12.5px] text-muted"><span><b className="text-sm text-ink">{fmt(f.transformers)}</b> {t("nwTransformers")}</span><span><b className="text-sm text-ink">{fmt(f.customers)}</b> {t("nwCustomers")}</span></span>
            {f.customers > 0 ? (
              <>
                <span className="flex h-[5px] overflow-hidden rounded-full bg-[#e7f0fa]"><i className="block h-full bg-[#2563a8]" style={{ width: `${(f.regular / f.customers) * 100}%` }} /><i className="block h-full bg-[#e8a08f]" style={{ width: `${((f.customers - f.regular) / f.customers) * 100}%` }} /></span>
                <span className="flex gap-3.5 text-xs text-muted"><span>{fmt(f.regular)} {t("nbRegular")}</span><span>{fmt(f.customers - f.regular)} {t("nbEnc")}</span></span>
              </>
            ) : <span className="text-xs text-[#8a5f13]">{t("nbNoCustomers")}</span>}
          </button>
        ))}
      </div>
    </>
  );
}

function FeederView({ id, go }: { id: number; go: Go }) {
  const { t } = useLanguage();
  const { data, failed } = useLoad(() => Promise.all([getFeeder(id), listFeederTransformers(id)]), [id]);
  if (failed) return <Failed />; if (!data) return <Loading />;
  const [f, rows] = data;
  return (
    <>
      <Crumbs parts={[[t("nbFeeders"), () => go({})], [f?.name ?? "—", null]]} />
      <p className="-mt-1 mb-3 text-[13px] text-muted">{fmt(rows.length)} {t("nwTransformers")} · {fmt(f?.customers ?? 0)} {t("nwCustomers")}{f?.needs_check && <> · <span className="text-[#a4402c]">{t("trCheck")}: {f.needs_check}</span></>}</p>
      <div className={`${card} hidden overflow-hidden md:block`}>
        <table className="w-full border-separate border-spacing-0 text-[13.5px]">
          <thead><tr>{[t("trCode"), t("nbPlace"), t("trCap"), t("trState"), t("nbCustomers")].map((h) => <th key={h} className="border-b border-line bg-[#f4f6fa] px-3 py-2.5 text-start text-xs font-semibold text-muted">{h}</th>)}</tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id} onClick={() => go({ f: id, t: r.id })} className="cursor-pointer hover:bg-paper-2">
              <td className="border-b border-line px-3 py-2.5"><span className="flex items-center gap-2"><b dir="ltr">{r.name}</b>{r.needs_check && <CheckPill />}</span></td>
              <td className="border-b border-line px-3 py-2.5"><bdi>{r.place ?? "—"}</bdi></td>
              <td className="border-b border-line px-3 py-2.5"><bdi dir="ltr">{r.capacity_kva ? `${r.capacity_kva} kVA` : "—"}</bdi></td>
              <td className="border-b border-line px-3 py-2.5"><StatePill s={r.qualified} /></td>
              <td className="border-b border-line px-3 py-2.5"><b>{fmt(r.customers)}</b></td>
            </tr>))}</tbody>
        </table>
      </div>
      <div className={`${card} overflow-hidden md:hidden`}>
        {rows.map((r) => (
          <button key={r.id} onClick={() => go({ f: id, t: r.id })} className="flex w-full items-center gap-2.5 border-t border-line px-3.5 py-3 text-start first:border-t-0">
            <span className="min-w-0 flex-1"><b className="flex items-center gap-2 text-[14.5px]"><bdi dir="ltr">{r.name}</bdi>{r.needs_check && <CheckPill />}</b><small className="block truncate text-xs text-muted"><bdi>{r.place ?? "—"}</bdi></small></span>
            <span className="whitespace-nowrap text-[13px] text-muted">{fmt(r.customers)} {t("nwCustomers")}</span>
          </button>
        ))}
      </div>
    </>
  );
}

function TransformerView({ id, go }: { id: number; go: Go }) {
  const { t } = useLanguage();
  const { data: tr, failed } = useLoad(() => getTransformer(id), [id]);
  if (failed) return <Failed />; if (!tr) return <Loading />;
  const rows: [string, string | number | null][] = [[t("trState"), tr.qualified], [t("trKind"), tr.kind], [t("trSerial"), tr.serial], [t("trPole"), tr.pole_no], [t("trOrigin"), tr.origin], [t("trSupply"), tr.supply], [t("trHv"), tr.hv_fuse], [t("trLv"), tr.lv_breaker], [t("trArrester"), tr.arrester], [t("trCable"), tr.cable]];
  return (
    <>
      <Crumbs parts={[[t("nbFeeders"), () => go({})], [tr.feeder_name ?? "—", tr.feeder_id ? () => go({ f: tr.feeder_id }) : null], [tr.name, null]]} />
      <div className="grid items-start gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
        <div className={`${card} p-3.5`}>
          <div className="mb-2.5 flex items-center gap-2.5">
            <span className="grid h-10 w-10 place-items-center rounded-[12px] bg-[#fbf1de] text-[#b07a1e]"><Icon name="transformer" className="h-5 w-5" /></span>
            <span><b className="block text-[17px]" dir="ltr" style={{ textAlign: "start" }}>{tr.name}</b><span className="text-[12.5px] text-muted"><bdi>{tr.feeder_name}</bdi>{tr.capacity_kva ? <> · <bdi dir="ltr">{tr.capacity_kva} kVA</bdi></> : null}</span></span>
          </div>
          {tr.needs_check && <p className="mb-2 mt-0 rounded-ctl border border-[#f0c4b8] bg-[#fbe9e3] px-3 py-2 text-[12.5px] text-[#a4402c]">{t("trCheck")}: {tr.needs_check}</p>}
          <div className="grid grid-cols-2 gap-1.5">{rows.filter(([, v]) => v).map(([k, v]) => <div key={k} className="rounded-[10px] bg-paper-2 px-2.5 py-1.5"><span className="block text-[11px] text-muted">{k}</span><b className="text-[13px]"><bdi>{v}</bdi></b></div>)}</div>
          {(tr.place || tr.latitude) && <p className="mb-0 mt-2.5 text-[13px]"><bdi>{tr.place}</bdi>{tr.latitude != null && tr.longitude != null && <> · <a href={mapLink(tr.latitude, tr.longitude)} target="_blank" rel="noreferrer" className="font-semibold text-[#2563a8]">{t("trMap")} ↗</a></>}</p>}
          {tr.notes && <p className="mb-0 mt-2 rounded-ctl bg-gold-50 px-3 py-2 text-[13px]"><bdi>{tr.notes}</bdi></p>}
        </div>
        <CustomerList tr={tr} />
      </div>
    </>
  );
}

function CustomerList({ tr }: { tr: TransformerRow }) {
  const { t } = useLanguage();
  const [kind, setKind] = useState<CustomerKind>("all");
  const [typed, setTyped] = useState(""), [q, setQ] = useState("");
  const [rows, setRows] = useState<Customer[] | null>(null), [total, setTotal] = useState(0), [failed, setFailed] = useState(false);
  // the page belongs to the filter it was asked for, so a new filter always starts at page 0
  const sig = `${tr.id}|${kind}|${q}`;
  const [pg, setPg] = useState({ sig, page: 0 });
  const page = pg.sig === sig ? pg.page : 0;
  useEffect(() => { const id = setTimeout(() => setQ(typed), 350); return () => clearTimeout(id); }, [typed]);
  useEffect(() => { setRows(null); }, [sig]);
  useEffect(() => {
    let on = true;
    listCustomers(tr.id, kind, q, page).then((r) => { if (!on) return; setTotal(r.total); setRows((old) => (page === 0 || !old ? r.rows : [...old, ...r.rows])); }).catch(() => on && setFailed(true));
    return () => { on = false; };
  }, [tr.id, kind, q, page]);
  const counts: Record<CustomerKind, number> = { all: tr.customers, regular: tr.regular, encroachment: tr.customers - tr.regular };
  if (!tr.customers) return <div className={`${card} p-6 text-center text-sm text-muted`}>{t("nbNoCustomersTr")}</div>;
  return (
    <div className="min-w-0">
      {/* The engineer's file links customers to a number that is not this transformer (question 9). */}
      <p role="note" className="mb-2.5 flex items-start gap-2 rounded-ctl border border-gold/40 bg-gold-50 px-3 py-2 text-[12.5px] text-gold-700">
        <Icon name="alert" className="mt-0.5 h-4 w-4 flex-none" />{t("nbLinkCheck")}
      </p>
      <div className="mb-2.5 flex flex-wrap items-center gap-2">
        <label className="flex min-w-[180px] flex-1 items-center gap-2 rounded-[12px] border border-line bg-paper px-3 py-2">
          <Icon name="search" className="h-4 w-4 text-muted" /><input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t("nbFindCustomer")} aria-label={t("nbFindCustomer")} className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none" />
        </label>
        <div className="inline-flex gap-[3px] rounded-[12px] bg-[#e6ebf2] p-[3px]" role="group">
          {(["all", "regular", "encroachment"] as const).map((k) => (
            <button key={k} onClick={() => setKind(k)} aria-pressed={kind === k} className={`rounded-[9px] px-3 py-1.5 text-[12.5px] ${kind === k ? "bg-paper font-semibold shadow-[0_1px_3px_rgba(5,30,57,.12)]" : "text-muted"}`}>
              {t(k === "all" ? "nbAll" : k === "regular" ? "nbRegular" : "nbEnc")} {fmt(counts[k])}
            </button>
          ))}
        </div>
      </div>
      {failed ? <Failed /> : !rows ? <Loading /> : (
        <>
          <div className={`${card} overflow-hidden`}>
            {rows.length === 0 ? <p className="m-0 p-4 text-sm text-muted">{t("nbNothing")}</p> : rows.map((c) => (
              <div key={c.id} className="flex items-center gap-2.5 border-t border-line px-3.5 py-2.5 text-[13.5px] first:border-t-0">
                <span className="min-w-0 flex-1">
                  <b className="flex flex-wrap items-center gap-2 font-semibold"><bdi>{c.name ?? "—"}</bdi><KindPill k={c.kind} /></b>
                  <small className="block text-xs text-muted">{t("nbAccount")}: <bdi dir="ltr">{c.account_no ?? "—"}</bdi> · {t("nbMeter")}: <bdi dir="ltr">{c.meter_no ?? "—"}</bdi>{c.category && <> · <bdi>{c.category}</bdi></>}</small>
                </span>
                {c.latitude != null && c.longitude != null && <a href={mapLink(c.latitude, c.longitude)} target="_blank" rel="noreferrer" aria-label={t("trMap")} className="grid h-8 w-8 flex-none place-items-center rounded-[10px] bg-[#e7f0fa] text-[#2563a8]"><Icon name="pin" className="h-4 w-4" /></a>}
              </div>
            ))}
          </div>
          {rows.length < total && <button onClick={() => setPg({ sig, page: page + 1 })} className="mt-2.5 w-full rounded-ctl border border-line bg-paper py-2.5 text-[13px] font-semibold">{t("nbMore").replace("{n}", String(rows.length)).replace("{t}", fmt(total))}</button>}
        </>
      )}
    </div>
  );
}

function SearchResults({ q, go }: { q: string; go: Go }) {
  const { t } = useLanguage();
  const { data, failed } = useLoad(() => searchNetwork(q), [q]);
  if (failed) return <Failed />; if (!data) return <Loading />;
  const head = (s: string) => <h4 className="mb-1.5 mt-3.5 text-[13px] font-bold text-muted first:mt-0">{s}</h4>;
  if (!data.transformers.length && !data.customers.length) return <p className="p-2 text-sm text-muted">{t("nbNothing")}</p>;
  return (
    <div>
      {data.transformers.length > 0 && <>{head(`${t("nbTransformers")} · ${data.transformers.length}`)}{data.transformers.map((r) => (
        <button key={r.id} onClick={() => go({ f: r.feeder_id, t: r.id })} className={`${card} mb-1.5 flex w-full items-center gap-2.5 px-3 py-2.5 text-start`}>
          <span className="grid h-8 w-8 flex-none place-items-center rounded-[10px] bg-[#fbf1de] text-[#b07a1e]"><Icon name="transformer" className="h-4 w-4" /></span>
          <span className="min-w-0 flex-1"><b className="block text-sm" dir="ltr" style={{ textAlign: "start" }}>{r.name}</b><small className="block truncate text-xs text-muted"><bdi>{r.feeder_name}</bdi> · <bdi>{r.place ?? "—"}</bdi></small></span>
          <span className="whitespace-nowrap text-xs text-muted">{fmt(r.customers)} {t("nwCustomers")}</span>
        </button>))}</>}
      {data.customers.length > 0 && <>{head(`${t("nbCustomers")} · ${data.customerTotal > data.customers.length ? t("nbFirstOf").replace("{n}", String(data.customers.length)).replace("{t}", fmt(data.customerTotal)) : data.customers.length}`)}{data.customers.map((c) => (
        <button key={c.id} onClick={() => c.transformer_id && go({ t: c.transformer_id })} className={`${card} mb-1.5 flex w-full items-center gap-2.5 px-3 py-2.5 text-start`}>
          <span className="grid h-8 w-8 flex-none place-items-center rounded-[10px] bg-[#e7f0fa] text-[#2563a8]"><Icon name="user" className="h-4 w-4" /></span>
          <span className="min-w-0 flex-1"><b className="block text-sm"><bdi>{c.name ?? "—"}</bdi></b><small className="block truncate text-xs text-muted"><bdi dir="ltr">{c.account_no ?? "—"}</bdi> · <bdi dir="ltr">{c.transformer ?? "—"}</bdi></small></span>
          <KindPill k={c.kind} />
        </button>))}</>}
    </div>
  );
}
