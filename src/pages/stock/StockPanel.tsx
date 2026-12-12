import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { fmtDateTime } from "@/lib/dates";
import { personNames, stockHistory, type StockEvent, type StockMeter } from "@/data/stock";
import { StockChip } from "./stockBits";
import { fill, meterTeam } from "./stockModel";

const nameCache: Record<string, string> = {};

// One meter: its status, team, installation and full history (phase 27). Read only: movements are made in batches.
export function StockPanel({ meter: m, wide, onClose }: { meter: StockMeter; wide: boolean; onClose: () => void }) {
  const { t } = useLanguage();
  const [hist, setHist] = useState<StockEvent[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [names, setNames] = useState<Record<string, string>>(() => ({ ...nameCache }));

  useEffect(() => {
    let live = true;
    setHist(null); setFailed(false);
    stockHistory(m.serial).then(async (h) => {
      if (!live) return;
      setHist(h);
      const need = h.map((e) => e.by_user).filter((x): x is string => !!x && !nameCache[x]);
      if (need.length) { Object.assign(nameCache, await personNames(need).catch(() => ({}))); if (live) setNames({ ...nameCache }); }
    }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [m.serial, m.status, m.last_code]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const first = hist ? [...hist].reverse().find((e) => e.kind === "receive" && !e.undo) : null;
  const box = (label: string, v: ReactNode) => (
    <div className="min-w-0 rounded-xl border border-line px-3 py-2"><span className="block text-[11.5px] text-muted">{label}</span><b className="block truncate text-[13px] font-semibold">{v}</b></div>
  );
  const line = (e: StockEvent): [string, string] => {
    if (e.kind === "installed") return [fill(t("skH_installed"), { task: e.code ?? "" }) + (e.note ? ` · ${fill(t("skHCust"), { c: e.note })}` : ""), "border-navy"];
    if (e.undo) return [fill(t("skH_undo"), { code: e.code }), "border-warn"];
    const key: StringKey = e.kind === "return" && e.from_status === "installed" ? "skH_returnInst" : `skH_${e.kind}`;
    const tone = { receive: "border-ok", issue: "border-[#1d5a9c]", return: "border-gold", damage: "border-bad" }[e.kind];
    return [fill(t(key), { code: e.code, team: e.to_team ?? "" }), tone];
  };
  const sub = (e: StockEvent) => e.kind === "installed"
    ? `${fill(t("skHInstBy"), { team: e.to_team ?? "—" })} · ${fmtDateTime(e.at)}`
    : `${(e.by_user && names[e.by_user]) || "—"} · ${fmtDateTime(e.at)}`;

  const shell = wide ? "flex h-full flex-col overflow-hidden rounded-card border border-line bg-paper shadow-card" : "fixed inset-0 z-40 flex flex-col bg-paper";
  return (
    <section className={shell} aria-label={m.serial}>
      <div className="flex items-start gap-2 border-b border-line px-4 py-3">
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2"><b className="text-[17px]" dir="ltr">{m.serial}</b><StockChip s={m.status} /></span>
          <small className="block truncate text-[12.5px] text-muted">{!m.in_stock ? t("skPanSubNo") : first ? fill(t("skPanSub"), { code: first.code }) : " "}</small>
        </span>
        <button type="button" onClick={onClose} aria-label={t("ifClose")} className="grid h-8 w-8 flex-none place-items-center rounded-full bg-paper-3"><Icon name="x" className="h-4 w-4" /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-24 pt-3 lg:pb-3">
        <div className="grid grid-cols-2 gap-2">
          {box(t("skPStatus"), t(`skSt_${m.status}`))}
          {box(t("skPTeam"), <bdi>{meterTeam(m) ?? "—"}</bdi>)}
          {box(t("skPInst"), m.task_id ? <bdi>{m.task_id}{m.customer_name ? ` · ${m.customer_name}` : ""}</bdi> : "—")}
          {box(t("skPIssued"), m.issued_team ? <bdi>{m.issued_team} · {fmtDateTime(m.issued_at!).slice(0, 10)}</bdi> : "—")}
        </div>
        {m.installation_id && (
          <div className="mt-3"><Link to={`/meters?open=${m.installation_id}`} className="inline-flex items-center gap-1.5 rounded-ctl border border-line px-3 py-1.5 text-[12.5px] font-semibold text-navy"><Icon name="meters" className="h-4 w-4" /><bdi>{m.task_id}</bdi></Link></div>
        )}
        <div className="mb-2 mt-4 text-[12px] font-semibold text-muted">{t("skHist")}</div>
        {failed ? <p className="text-[13px] text-bad">{t("hxLoadFailed")}</p> : !hist ? <p className="text-[13px] text-muted">{t("loading")}</p> : !hist.length ? <p className="text-[13px] text-muted">{t("skHistNone")}</p> : (
          <ol className="m-0 flex list-none flex-col gap-2.5 p-0">
            {hist.map((e, i) => {
              const [text, tone] = line(e);
              return (
                <li key={i} className={`border-s-[3px] ps-3 ${tone}`}>
                  <b className="block text-[13px] font-semibold"><bdi>{text}</bdi></b>
                  {e.kind !== "installed" && e.note && <span className="block text-[12.5px]"><bdi dir="auto">«{e.note}»</bdi></span>}
                  <small className="block text-[11.5px] text-muted"><bdi>{sub(e)}</bdi></small>
                </li>
              );
            })}
          </ol>
        )}
        {m.status === "installed" && <p className="mb-0 mt-4 text-[12px] text-muted">{t("skPanNote")}</p>}
      </div>
    </section>
  );
}
