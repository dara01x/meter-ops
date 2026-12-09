import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLanguage } from "@/i18n/LanguageContext";
import { usePerson } from "@/app/session";
import { ROLES } from "@/app/roles";
import { Icon, type IconName } from "@/components/ui/Icon";
import { getTransformer, listFeederTransformers, type TransformerRow } from "@/data/network";
import { getCustomer, getInstallation, type MapCustomer, type MapInstallationDetail } from "@/data/map";
import { fmtDateTime } from "@/lib/dates";
import { directionsUrl, FEEDER_COLORS, MAP_COLORS, type Model, type Sel } from "./mapModel";

const fmt = (n: number) => n.toLocaleString("en-US");

/** The chosen point's details: a side card on a computer, a sheet from the bottom on a phone. */
export function MapPanel({ model, sel, seesInstalls, onClose, onPick, onCopy }: { model: Model; sel: Sel; seesInstalls: boolean; onClose: () => void; onPick: (s: Sel) => void; onCopy: () => void }) {
  return (
    <div className="absolute inset-x-0 bottom-0 z-30 max-h-[62%] overflow-auto rounded-t-[24px] bg-paper pb-28 shadow-[0_-14px_30px_-18px_rgba(5,30,57,.5)]
      md:inset-x-auto md:bottom-auto md:end-3 md:top-16 md:max-h-[calc(100%-80px)] md:w-[340px] md:rounded-card md:border md:border-line md:pb-0 md:shadow-float">
      <div className="mx-auto mt-2 h-[5px] w-10 rounded-full bg-paper-3 md:hidden" />
      {sel.kind === "t" && <TrCard model={model} id={sel.id} onClose={onClose} onCopy={onCopy} />}
      {sel.kind === "c" && <CustomerCard model={model} id={sel.id} seesInstalls={seesInstalls} onClose={onClose} onCopy={onCopy} />}
      {sel.kind === "f" && <FeederCard model={model} id={sel.id} onClose={onClose} onCopy={onCopy} />}
      {sel.kind === "i" && <InstallCard model={model} id={sel.id} onClose={onClose} onPick={onPick} onCopy={onCopy} />}
    </div>
  );
}

function Head({ icon, tone, title, sub, onClose }: { icon: React.ReactNode; tone: string; title: React.ReactNode; sub: React.ReactNode; onClose: () => void }) {
  const { t } = useLanguage();
  return (
    <div className="flex items-center gap-3 px-4 pb-2.5 pt-3.5">
      <span className={`grid h-11 w-11 flex-none place-items-center rounded-[13px] ${tone}`}>{icon}</span>
      <div className="min-w-0 flex-1"><b className="block truncate text-[16.5px] leading-snug">{title}</b><small className="block truncate text-[12.5px] text-muted">{sub}</small></div>
      <button type="button" onClick={onClose} aria-label={t("mpClose")} className="grid h-8 w-8 flex-none place-items-center rounded-full bg-paper-2 text-muted hover:text-ink"><Icon name="x" className="h-3.5 w-3.5" /></button>
    </div>
  );
}
const Body = ({ children }: { children: React.ReactNode }) => <div className="flex flex-col gap-2.5 px-4 pb-4">{children}</div>;
function Stats({ items }: { items: [number | string, string][] }) {
  return <div className="grid grid-cols-3 gap-1.5">{items.map(([n, l]) => <div key={l} className="rounded-xl bg-paper-2 px-2.5 py-2"><b className="block text-[16px]">{typeof n === "number" ? fmt(n) : n}</b><span className="text-[11.5px] text-muted">{l}</span></div>)}</div>;
}
function Facts({ items }: { items: [string, React.ReactNode, boolean?][] }) {
  return <div className="grid grid-cols-2 gap-1.5">{items.map(([k, v, wide]) => <div key={k} className={`rounded-xl bg-paper-2 px-2.5 py-2 ${wide ? "col-span-2" : ""}`}><span className="block text-[11.5px] text-muted">{k}</span><b className="text-[13.5px] font-semibold">{v}</b></div>)}</div>;
}
type Act = { icon: IconName; label: string; onClick?: () => void; href?: string; main?: boolean };
function Actions({ items }: { items: Act[] }) {
  const cls = (main?: boolean) => `flex flex-col items-center gap-1.5 rounded-tile border px-1 py-2.5 text-[12px] font-semibold ${main ? "border-navy bg-navy text-white" : "border-line bg-paper text-ink hover:bg-paper-2"}`;
  return (
    <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((a) => a.href
        ? <a key={a.label} href={a.href} target="_blank" rel="noopener" className={cls(a.main)}><Icon name={a.icon} className={`h-[18px] w-[18px] ${a.main ? "text-gold" : "text-navy"}`} />{a.label}</a>
        : <button key={a.label} type="button" onClick={a.onClick} className={cls(a.main)}><Icon name={a.icon} className={`h-[18px] w-[18px] ${a.main ? "text-gold" : "text-navy"}`} />{a.label}</button>)}
    </div>
  );
}
function useLoad<T>(load: () => Promise<T>, deps: unknown[]): T | null | undefined {
  const [v, setV] = useState<T | null | undefined>(undefined);
  useEffect(() => { let on = true; setV(undefined); load().then((x) => on && setV(x)).catch(() => on && setV(null)); return () => { on = false; }; }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return v;
}
const Wait = () => <div className="px-4 pb-5 pt-2"><div className="h-24 animate-pulse rounded-tile bg-paper-2" /></div>;
function useCanBrowse() { const { role } = usePerson(); return ROLES[role].menu.includes("network"); }

// A transformer's card shows its own details only: the engineer's file does not yet say which customers
// it feeds (question 9 on the Network page), so no customer counts here.
function TrCard({ model, id, onClose, onCopy }: { model: Model; id: number; onClose: () => void; onCopy: () => void }) {
  const { t } = useLanguage(); const nav = useNavigate(); const canBrowse = useCanBrowse();
  const row = useLoad<TransformerRow | null>(() => getTransformer(id), [id]);
  const i = model.trIndex.get(id);
  if (i === undefined) return null;
  const code = model.data.tr.code[i], fid = model.data.tr.feeder[i], feeder = model.data.feeders.find((f) => f.id === fid)?.name ?? "";
  const sub = <><bdi>{feeder}</bdi>{row?.capacity_kva ? <> · <bdi dir="ltr">{row.capacity_kva} kVA</bdi></> : null}</>;
  const facts: [string, React.ReactNode, boolean?][] = row ? [
    ...(row.kind ? [[t("trKind"), row.kind]] : []), ...(row.qualified ? [[t("trState"), row.qualified]] : []),
    ...(row.pole_no ? [[t("trPole"), <bdi key="p" dir="ltr">{row.pole_no}</bdi>]] : []), ...(row.serial ? [[t("trSerial"), <bdi key="s" dir="ltr">{row.serial}</bdi>]] : []),
    ...(row.place ? [[t("nbPlace"), <bdi key="pl">{row.place}</bdi>, true]] : []),
    ...(row.needs_check ? [[t("mpNeedsCheck"), <span key="n" className="text-warn">{row.needs_check}</span>, true]] : []),
  ] as [string, React.ReactNode, boolean?][] : [];
  return (<>
    <Head icon={<span className="h-5 w-5 rounded-[5px] bg-gold ring-2 ring-paper" />} tone="bg-gold-100" title={<bdi dir="ltr">{code}</bdi>} sub={sub} onClose={onClose} />
    <Body>
      {row === undefined ? <Wait /> : facts.length > 0 && <Facts items={facts} />}
      <Actions items={[
        { icon: "directions", label: t("mpActDir"), main: true, href: directionsUrl(model.data.tr.lat[i], model.data.tr.lng[i]) },
        ...(canBrowse ? [{ icon: "records" as IconName, label: t("mpActDetails"), onClick: () => nav(`/network?tab=browse&f=${fid}&t=${id}`) }] : []),
        { icon: "link", label: t("mpActLink"), onClick: onCopy }]} />
    </Body>
  </>);
}

function InstallLine({ model, customerId }: { model: Model; customerId: number }) {
  const { t } = useLanguage();
  const m = model.instOf.get(customerId);
  if (!m) return <div className="flex items-center gap-2.5 rounded-tile bg-paper-2 px-3 py-2.5 text-[13px] text-muted"><Icon name="clock" className="h-4 w-4" />{t("mpInstNo")}</div>;
  const tone = m.status === "approved" ? "bg-ok/10 text-ok" : m.status === "pending" ? "bg-gold-50 text-gold-700" : "bg-bad/10 text-bad";
  return (
    <div className={`flex items-center gap-2.5 rounded-tile px-3 py-2.5 text-[13px] ${tone}`}>
      <span className="grid h-8 w-8 flex-none place-items-center rounded-[10px] bg-paper"><Icon name={m.status === "approved" ? "check" : "clock"} className="h-4 w-4" /></span>
      <span className="min-w-0"><b className="block text-[13.5px]">{t(m.status === "approved" ? "mpInstOk" : m.status === "pending" ? "mpInstWait" : "mpInstBack")}</b><bdi dir="ltr">{m.code}</bdi> · <bdi dir="ltr">{fmtDateTime(m.at)}</bdi></span>
    </div>
  );
}

function CustomerCard({ model, id, seesInstalls, onClose, onCopy }: { model: Model; id: number; seesInstalls: boolean; onClose: () => void; onCopy: () => void }) {
  const { t } = useLanguage();
  const c = useLoad<MapCustomer | null>(() => getCustomer(id), [id]);
  const i = model.cuIndex.get(id); if (i === undefined) return null;
  const regular = model.data.cu.regular[i] === 1;
  const kind = <span className={`me-1 rounded-full px-2 py-px text-[11px] font-semibold ${regular ? "bg-navy-50 text-navy-500" : "bg-map-enc/15 text-bad"}`}>{t(regular ? "mpRegular" : "mpEnc")}</span>;
  return (<>
    <Head icon={<Icon name="house" className="h-5 w-5" />} tone="bg-navy-50 text-navy-500" title={c === undefined ? "…" : <bdi>{c?.name || "—"}</bdi>} sub={<>{kind}{c?.category ? <bdi>{c.category}</bdi> : null}</>} onClose={onClose} />
    <Body>
      {c === undefined ? <Wait /> : <Facts items={[
        [t("mpAcc"), <bdi key="a" dir="ltr">{c?.account_no || "—"}</bdi>], [t("mpMeter"), <bdi key="m" dir="ltr">{c?.meter_no || "—"}</bdi>],
        ...(c?.phone ? [[t("mpPhone"), <a key="p" href={`tel:${c.phone}`} className="text-navy-500 underline-offset-2 hover:underline"><bdi dir="ltr">{c.phone}</bdi></a>, true]] : []),
        ] as [string, React.ReactNode, boolean?][]} />}
      {seesInstalls && <InstallLine model={model} customerId={id} />}
      <Actions items={[
        { icon: "directions", label: t("mpActDir"), main: true, href: directionsUrl(model.data.cu.lat[i], model.data.cu.lng[i]) },
        { icon: "link", label: t("mpActLink"), onClick: onCopy }]} />
    </Body>
  </>);
}

function FeederCard({ model, id, onClose, onCopy }: { model: Model; id: number; onClose: () => void; onCopy: () => void }) {
  const { t } = useLanguage(); const nav = useNavigate(); const canBrowse = useCanBrowse();
  const f = model.data.feeders.find((x) => x.id === id), c = model.byFeeder.get(id);
  const trs = useLoad<TransformerRow[]>(() => listFeederTransformers(id), [id]);
  if (!f || !c) return null;
  const kva = trs ? trs.reduce((n, r) => n + (r.capacity_kva ?? 0), 0) : null;
  const notQualified = trs ? trs.filter((r) => r.qualified && r.qualified.includes("غير")).length : null;
  const color = FEEDER_COLORS[(model.feederIndex.get(id) ?? 0) % FEEDER_COLORS.length];
  return (<>
    <Head icon={<Icon name="feeder" className="h-5 w-5" />} tone="bg-paper-2" title={<bdi>{f.name}</bdi>} sub={<span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />{t("nbFeeders")}</span>} onClose={onClose} />
    <Body>
      <Stats items={[[c.transformers, t("mpTransformers")], [kva === null ? "…" : `${fmt(kva)}`, "kVA"], [notQualified === null ? "…" : notQualified, t("mpNotQualified")]]} />
      <Actions items={[
        ...(canBrowse ? [{ icon: "transformer" as IconName, label: t("mpActTrs"), main: true, onClick: () => nav(`/network?tab=browse&f=${id}`) }] : []),
        { icon: "link", label: t("mpActLink"), onClick: onCopy }]} />
    </Body>
  </>);
}

function InstallCard({ model, id, onClose, onPick, onCopy }: { model: Model; id: string; onClose: () => void; onPick: (s: Sel) => void; onCopy: () => void }) {
  const { t } = useLanguage();
  const d = useLoad<MapInstallationDetail | null>(() => getInstallation(id), [id]);
  const m = model.inst.find((x) => x.id === id); if (!m) return null;
  const st = m.status === "approved" ? "mpLgOk" : m.status === "pending" ? "mpLgWait" : "mpLgBack";
  const color = m.status === "approved" ? MAP_COLORS.ok : m.status === "pending" ? MAP_COLORS.wait : MAP_COLORS.back;
  return (<>
    <Head icon={<span className="h-4 w-4 rounded-full ring-[3px] ring-paper" style={{ background: color }} />} tone="bg-paper-2" title={<bdi dir="ltr">{m.code}</bdi>} sub={<>{t("mpInstTitle")} · {t(st)}</>} onClose={onClose} />
    <Body>
      {d === undefined ? <Wait /> : <Facts items={[
        [t("nbCustomers"), <bdi key="n">{d?.customer_name || "—"}</bdi>, true], [t("mpAcc"), <bdi key="a" dir="ltr">{d?.customer_account || "—"}</bdi>],
        [t("mpNewSerial"), <bdi key="s" dir="ltr">{d?.new_serial || "—"}</bdi>], [t("mpTeam"), <bdi key="t">{d?.team || "—"}</bdi>], [t("mpSent"), <bdi key="w" dir="ltr">{fmtDateTime(m.at)}</bdi>]]} />}
      {m.customerId === null && <p className="m-0 text-[12.5px] text-muted">{t("mpNoMatch")}</p>}
      <Actions items={[
        ...(m.customerId !== null ? [{ icon: "house" as IconName, label: t("mpActCustomer"), main: true, onClick: () => onPick({ kind: "c", id: m.customerId! }) }] : []),
        { icon: "directions", label: t("mpActDir"), main: m.customerId === null, href: directionsUrl(m.lat, m.lng) },
        { icon: "link", label: t("mpActLink"), onClick: onCopy }]} />
    </Body>
  </>);
}
