import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import type { Task } from "@/data/tasks";
import type { Fix } from "@/data/work";
import { getFix, watchLocation } from "@/lib/location";
import { shrinkPhoto } from "@/lib/photo";
import {
  PHOTOS, SendFailed, cleanPhone, digits, listPlans, metresBetween, phoneOk, precheck, readingOf, sealOk, sendInstallation,
  type MeterType, type NearCustomer, type PhotoKey, type Precheck, type SendInput, type TaskTransformer,
} from "@/data/install";
import { areaFind, areaNear, areaTransformers, flush, listOutbox, queueMeter, removeItem, type OutItem } from "@/data/outbox";
import type { PaidPlace } from "@/data/payments";
import { PlaceChoice } from "@/components/PlaceChoice";
import { ScanDialog } from "./ScanDialog";

// The installation form (phase 14): customer → meter → photos → notes, one send. What is typed is kept on the
// phone as a draft until the record is sent. Warnings never stop a send; real mistakes do.
// Phase 16: without internet "Send" becomes "Save on the phone": the record and its photos go into the outbox and
// are sent by themselves. `fixItem` opens a record the database refused, with its data and photos, to be fixed.

type Draft = {
  clientId: string; technician: string; customer: NearCustomer | null; account: string; custName: string; manual: boolean;
  trId: number | null; meterType: MeterType | ""; oldSerial: string; oldReading: string; newSerial: string; scanned: boolean; notes: string;
  // Phase 31: typed seal numbers, and the encroachment customer (no account; pays for the meter, the first payment now).
  sealTop: string; sealBottom: string; enc: boolean; phone: string; plan: 0 | 1 | 2 | 3; place: PaidPlace | ""; got: boolean; receipt: string;
};
const PHOTO_LABEL: Record<PhotoKey, StringKey> = { old: "ifPhOld", new: "ifPhNew", final: "ifPhFinal", seal_top: "ifPhSealTop", seal_bottom: "ifPhSealBottom", coupon: "ifPhCoupon" };
const fresh = (technician: string): Draft => ({
  clientId: crypto.randomUUID(), technician, customer: null, account: "", custName: "", manual: false, trId: null, meterType: "", oldSerial: "", oldReading: "", newSerial: "", scanned: false, notes: "",
  sealTop: "", sealBottom: "", enc: false, phone: "", plan: 0, place: "", got: false, receipt: "",
});
/** Today in Iraq (YYYY-MM-DD) and a date k months later (the last day of a short month if needed), as the database counts them. */
const iraqToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Baghdad" });
const plusMonths = (iso: string, k: number) => { const [y, m, d] = iso.split("-").map(Number); const last = new Date(Date.UTC(y, m + k, 0)).getUTCDate(); return new Date(Date.UTC(y, m - 1 + k, Math.min(d, last))).toISOString().slice(0, 10); };
const dmy = (iso: string) => iso.split("-").reverse().join("/");
const PLANS_KEY = "mo-enc-plans";

const input = "w-full rounded-ctl border-[1.5px] border-line bg-paper px-3 py-2.5 text-[15px] outline-none focus:border-navy-200";
const label = "mb-1 block text-[12.5px] text-muted";

/** The form's draft rebuilt from a record kept in the outbox (to fix it). */
function draftOf(it: OutItem): Draft {
  const m = it.meter!;
  const customer: NearCustomer | null = m.customerId != null
    ? { id: m.customerId, name: m.customerName || null, account_no: m.account || null, meter_no: null, kind: "regular", category: null, lat: m.fix.lat, lng: m.fix.lng, distance_m: null, installed: null } : null;
  return {
    clientId: crypto.randomUUID(), // a new record number: the refused one never got in, and its photos stay where they are
    technician: m.technician, customer, account: m.account, custName: m.customerName, manual: !customer, trId: m.transformerId,
    meterType: m.meterType, oldSerial: m.oldSerial, oldReading: m.oldReading == null ? "" : String(m.oldReading), newSerial: m.newSerial, scanned: m.scanned, notes: m.notes,
    sealTop: m.sealTop ?? "", sealBottom: m.sealBottom ?? "", enc: !!m.enc, phone: m.enc?.phone ?? "", plan: m.enc?.plan ?? 0, place: m.enc?.place ?? "", got: !!m.enc, receipt: m.enc?.receipt ?? "",
  };
}

export function InstallForm({ task, userId, fixItem, onClose, onSent }: { task: Task; userId: string; fixItem?: OutItem; onClose: () => void; onSent: () => void }) {
  const { t } = useLanguage();
  const key = `mo-inst-${userId}-${task.id}`, techKey = `mo-tech-${userId}`;
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);
  const [d, setD] = useState<Draft>(() => {
    if (fixItem?.meter) return draftOf(fixItem);
    // A draft from before phase 31 lacks the new boxes: they start empty.
    try { const s = JSON.parse(localStorage.getItem(key) || "null") as Draft | null; if (s?.clientId) return { ...fresh(s.technician ?? ""), ...s }; } catch { /* no draft */ }
    let tech = ""; try { tech = localStorage.getItem(techKey) ?? ""; } catch { /* none */ }
    return fresh(tech);
  });
  const up = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  useEffect(() => { if (fixItem) return; try { localStorage.setItem(key, JSON.stringify(d)); } catch { /* full: the form still works */ } }, [d, key, fixItem]);

  // encroachment plan amounts (kept on the phone for working without internet)
  const [plans, setPlans] = useState<Record<number, number>>(() => { try { return JSON.parse(localStorage.getItem(PLANS_KEY) || "{}"); } catch { return {}; } });
  useEffect(() => { listPlans().then((p) => { setPlans(p); try { localStorage.setItem(PLANS_KEY, JSON.stringify(p)); } catch { /* fine */ } }).catch(() => {}); }, []);
  const money = (n: number | undefined) => (n == null ? "" : `${n.toLocaleString("en-US")} ${t("ifIqd")}`);

  // location, the task's transformers, the customers nearby
  const [fix, setFix] = useState<Fix | null>(null);
  const [trs, setTrs] = useState<TaskTransformer[]>([]);
  const [near, setNear] = useState<NearCustomer[] | null>(null);
  const [found, setFound] = useState<NearCustomer[] | null>(null);
  const [q, setQ] = useState("");
  useEffect(() => watchLocation((_s, f) => { if (f) setFix(f); }), []);
  useEffect(() => { areaTransformers(task.id).then(setTrs).catch(() => {}); }, [task.id]);
  const nearAt = useRef<Fix | null>(null);
  useEffect(() => {
    if (!fix || d.customer || d.manual) return;
    if (nearAt.current && metresBetween(nearAt.current, fix) < 15) return;
    nearAt.current = fix;
    areaNear(task.id, fix.lat, fix.lng).then(setNear).catch(() => setNear([]));
  }, [fix, d.customer, d.manual]);
  useEffect(() => {
    if (q.trim().length < 2) { setFound(null); return; }
    const id = setTimeout(() => { areaFind(task.id, q, fix).then(setFound).catch(() => setFound([])); }, 350);
    return () => clearTimeout(id);
  }, [q, fix, task.id]);
  const nearestTr = useMemo(() => {
    const withPos = trs.filter((x) => x.lat != null && x.lng != null);
    if (!fix || !withPos.length) return trs[0]?.id ?? null;
    return withPos.reduce((a, b) => (metresBetween(fix, { lat: a.lat!, lng: a.lng! }) <= metresBetween(fix, { lat: b.lat!, lng: b.lng! }) ? a : b)).id;
  }, [trs, fix]);
  const trId = d.trId ?? nearestTr;

  // photos (kept in memory; a photo is large, so the draft keeps only the text)
  const [photos, setPhotos] = useState<Partial<Record<PhotoKey, { blob: Blob; url: string }>>>(() => {
    const out: Partial<Record<PhotoKey, { blob: Blob; url: string }>> = {};
    for (const [k, b] of Object.entries(fixItem?.meter?.photos ?? {})) if (b) out[k as PhotoKey] = { blob: b, url: URL.createObjectURL(b) };
    return out;
  });
  const onPhoto = async (k: PhotoKey, f: File | undefined) => {
    if (!f) return;
    try { const blob = await shrinkPhoto(f); setPhotos((p) => { if (p[k]) URL.revokeObjectURL(p[k]!.url); return { ...p, [k]: { blob, url: URL.createObjectURL(blob) } }; }); } catch { /* not an image */ }
  };
  useEffect(() => () => { Object.values(photos).forEach((p) => p && URL.revokeObjectURL(p.url)); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (c: NearCustomer) => {
    up({ customer: c, manual: false, account: c.account_no ?? "", custName: c.name ?? "", oldSerial: d.oldSerial || (c.meter_no ? digits(c.meter_no) : "") });
    setQ(""); setFound(null);
  };
  const photosNeeded = PHOTOS.filter((p) => p.required || (p.key === "old" && digits(d.oldSerial))).map((p) => p.key);
  const photosLeft = photosNeeded.filter((k) => !photos[k]);
  // An encroachment customer needs a name (the account may be empty); any other customer a chosen house or an account.
  const encName = (d.custName.trim() || d.customer?.name || "").trim();
  const hasCustomer = d.enc ? !!encName : !!d.customer || !!digits(d.account);
  const fieldsLeft = [!d.technician.trim(), !hasCustomer, !d.meterType, !digits(d.newSerial), !sealOk(d.sealTop), !sealOk(d.sealBottom), d.enc && !d.plan, d.enc && !d.place, d.enc && !d.got].filter(Boolean).length;
  const ready = fieldsLeft === 0 && photosLeft.length === 0 && !!fix;
  const leftText = [fieldsLeft ? t("ifLeftFields").replace("{n}", String(fieldsLeft)) : "", photosLeft.length ? t("ifLeftPhotos").replace("{n}", String(photosLeft.length)) : "", fix ? "" : t("ifLeftLoc")].filter(Boolean).join(" · ");

  const [scan, setScan] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warns, setWarns] = useState<string[] | null>(null);
  const [sent, setSent] = useState<{ code: string; queued: boolean; summary: [string, string][] } | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const fail = (m: string) => { setError(m); setBusy(false); top.current?.scrollTo({ top: 0, behavior: "smooth" }); };

  const send = useCallback(async (anyway: boolean) => {
    setError(null);
    if (!d.technician.trim()) return fail(t("ifReqTech"));
    if (d.enc) {
      if (!encName) return fail(t("ifReqName"));
      if (cleanPhone(d.phone) && !phoneOk(cleanPhone(d.phone))) return fail(t("ifNeedPhone"));
      if (!d.plan) return fail(t("ifNeedPlan"));
      if (!d.place) return fail(t("pyNeedPlace"));
      if (!d.got) return fail(t("ifNeedGot"));
    } else if (!hasCustomer) return fail(t("ifReqAccount"));
    if (!d.meterType) return fail(t("ifReqType"));
    const newSerial = digits(d.newSerial);
    if (!newSerial) return fail(t("ifReqNew"));
    const reading = readingOf(d.oldReading);
    if (Number.isNaN(reading)) return fail(t("ifReqOldReading"));
    for (const k of photosNeeded) if (!photos[k]) return fail(t("ifReqPhoto").replace("{p}", t(PHOTO_LABEL[k])));
    if (!digits(d.sealTop) || !digits(d.sealBottom)) return fail(t("ifReqSeal"));
    if (!sealOk(d.sealTop) || !sealOk(d.sealBottom)) return fail(t("ifSealBad"));
    setBusy(true);
    const f = fix ?? await getFix(15_000);
    if (!f) return fail(t("ifReqLoc"));
    const account = digits(d.account);
    let pre: Precheck | null = null;
    // Without internet the duplicate check waits for the arrival (the database always checks it).
    if (navigator.onLine) { try { pre = await precheck(newSerial, account, d.customer?.id ?? null); } catch { /* the database checks again on arrival */ } }
    if (pre?.serial) return fail((pre.serial.team ? t("ifDupSerialTeam").replace("{team}", pre.serial.team) : t("ifDupSerial")).replace("{c}", pre.serial.code));
    if (!anyway) {
      const w: string[] = [];
      if (newSerial.length !== 11) w.push(t("ifWarnDigits").replace("{n}", String(newSerial.length)));
      if (pre && account && !pre.account_known && !d.customer) w.push(t("ifWarnUnknown"));
      if (d.customer && metresBetween(f, d.customer) > 100) w.push(t("ifWarnFar").replace("{m}", String(metresBetween(f, d.customer))));
      if (f.acc > 50) w.push(t("ifWarnAcc").replace("{m}", String(Math.round(f.acc))));
      const has = pre?.account?.code ?? d.customer?.installed; if (has) w.push(t("ifWarnHas").replace("{c}", has));
      if (w.length) { setWarns(w); setBusy(false); top.current?.scrollTo({ top: 0, behavior: "smooth" }); return; }
    }
    setWarns(null);
    try {
      const blobs: Partial<Record<PhotoKey, Blob>> = {}; for (const k of Object.keys(photos) as PhotoKey[]) blobs[k] = photos[k]!.blob;
      const input: SendInput = {
        clientId: d.clientId, userId, taskId: task.id, transformerId: trId!, technician: d.technician, customerId: d.customer?.id ?? null, account,
        customerName: d.enc ? encName : d.custName, meterType: d.meterType as MeterType, oldSerial: digits(d.oldSerial), oldReading: reading, newSerial, scanned: d.scanned,
        notes: d.notes, fix: f, photos: blobs, sealTop: digits(d.sealTop), sealBottom: digits(d.sealBottom),
        enc: d.enc && d.plan && d.place ? { phone: d.phone, plan: d.plan, place: d.place, receipt: d.receipt } : null,
      };
      const keep = async () => { await queueMeter({ userId, taskId: task.id, taskCode: task.code, taskArea: task.area }, input, d.custName || d.customer?.name || account, fixItem?.id); void flush(userId); return ""; };
      let code = "", queued = false;
      // No internet, or something older waits in the outbox (it must arrive first): keep it on the phone.
      if (!navigator.onLine || (await listOutbox(userId)).some((i) => i.state === "wait" && i.id !== fixItem?.id)) { code = await keep(); queued = true; }
      else {
        try { code = await sendInstallation(input); if (fixItem) await removeItem(fixItem.id); }
        catch (e) { if (e instanceof SendFailed && e.kind === "network") { code = await keep(); queued = true; } else throw e; }
      }
      try { localStorage.setItem(techKey, d.technician.trim()); localStorage.removeItem(key); } catch { /* fine */ }
      setSent({ code, queued, summary: [[t("ifSumCustomer"), (d.enc ? encName : d.custName || d.customer?.name) || "—"], [t("ifSumAccount"), account || "—"], ...(d.enc ? [[t("ifPlan"), t(`ifP${d.plan}` as StringKey)] as [string, string]] : []), [t("ifSumNew"), newSerial], [t("ifSumPhotos"), `${Object.keys(photos).length}`], [t("ifSumLoc"), `±${Math.round(f.acc)} m`]] });
      setBusy(false); onSent();
    } catch (e) {
      if (e instanceof SendFailed) fail(e.kind === "network" ? t("ifNeedNet") : e.kind === "duplicate" ? t("ifDupSerial").replace("{c}", "") : t("ifRefused").replace("{m}", e.detail));
      else fail(t("ifNeedNet"));
    }
  }, [d, fix, hasCustomer, encName, photos, photosNeeded, t, task.id, task.code, task.area, trId, userId, key, techKey, onSent, fixItem]); // eslint-disable-line react-hooks/exhaustive-deps

  const again = () => { setSent(null); setPhotos({}); setWarns(null); setError(null); setQ(""); nearAt.current = null; setD(fresh(d.technician.trim())); };
  const close = () => { onClose(); };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !scan) close(); };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const sec = (n: number, title: string, ok: boolean, body: React.ReactNode) => (
    <section className="mb-2.5 rounded-[18px] border border-line bg-paper p-3">
      <div className="mb-2.5 flex items-center gap-2.5"><span className="grid h-6 w-6 flex-none place-items-center rounded-lg bg-navy text-xs font-bold text-gold">{n}</span><b className="flex-1 text-[14.5px]">{title}</b>
        {ok && <span className="flex items-center gap-1 text-[11.5px] font-semibold text-ok"><Icon name="check" className="h-3.5 w-3.5" /></span>}</div>
      {body}
    </section>
  );
  const cust = (c: NearCustomer, on: boolean) => (
    <button key={c.id} type="button" onClick={() => pick(c)} aria-pressed={on}
      className={`flex w-full items-center gap-2.5 rounded-[13px] border-[1.5px] bg-paper px-3 py-2.5 text-start ${on ? "border-navy shadow-[0_0_0_3px_rgba(5,30,57,.08)]" : "border-line"}`}>
      <span className={`h-[18px] w-[18px] flex-none rounded-full border-2 ${on ? "border-[5px] border-navy" : "border-[#c3cfdc]"}`} />
      <span className="min-w-0 flex-1">
        <b className="block truncate text-[13.5px]"><bdi>{c.name || (c.kind === "encroachment" ? t("ifEnc") : "—")}</bdi>
          <span className={`ms-1.5 rounded-full px-1.5 py-px text-[10.5px] font-semibold ${c.kind === "regular" ? "bg-navy-50 text-navy-500" : "bg-map-enc/15 text-bad"}`}>{t(c.kind === "regular" ? "ifRegular" : "ifEnc")}</span></b>
        <small className="text-[11.5px] text-muted"><bdi dir="ltr">{c.account_no ?? t("ifNoAccount")}</bdi>{c.installed ? <span className="text-warn"> · {t("ifInstalledAlready").replace("{c}", c.installed)}</span> : null}</small>
      </span>
      {c.distance_m != null && <span className="whitespace-nowrap text-xs font-bold text-navy-500" dir="ltr">{c.distance_m} m</span>}
    </button>
  );

  if (sent) {
    return (
      <Shell title={t("ifTitle")} sub={task.code} onClose={close} back={t("ifClose")}>
        <div className="px-3.5 py-8 text-center">
          <span className="mx-auto mb-3.5 grid h-[74px] w-[74px] place-items-center rounded-3xl bg-ok/10 text-ok"><Icon name="check" className="h-9 w-9" /></span>
          <h3 className="m-0 mb-1 text-xl">{t(sent.queued ? "ifSavedTitle" : "ifDone")}</h3>
          <p className="mb-4 mt-0 text-[13.5px] text-muted">{t(sent.queued ? "ifSavedSub" : "ifDoneSub")}</p>
          {sent.code && <span className="mb-3.5 inline-block rounded-[10px] bg-navy px-3 py-1 font-bold tracking-wide text-gold" dir="ltr">{sent.code}</span>}
          <div className="mb-4 overflow-hidden rounded-tile border border-line bg-paper text-start text-[13px]">
            {sent.summary.map(([k, v]) => <div key={k} className="flex justify-between gap-2.5 border-t border-line px-3 py-2 first:border-0"><span className="text-muted">{k}</span><b><bdi>{v}</bdi></b></div>)}
          </div>
          <button onClick={again} className="flex w-full items-center justify-center gap-2.5 rounded-ctl bg-gold py-3.5 text-[15px] font-bold text-navy"><Icon name="plus" className="h-5 w-5" />{t("ifNext")}</button>
          <button onClick={close} className="mt-3 text-[13.5px] font-semibold text-navy-500">{t("ifBackTask")}</button>
        </div>
      </Shell>
    );
  }

  const shown = found ?? near;
  return (
    <Shell title={t("ifTitle")} sub={`${task.code} · ${task.area}`} onClose={close} back={t("ifClose")} scroller={top}
      footer={
        <div className="border-t border-line bg-paper px-3 pb-3.5 pt-2.5 shadow-[0_-10px_24px_-16px_rgba(5,30,57,.4)]" style={{ paddingBottom: "max(14px, env(safe-area-inset-bottom))" }}>
          <div className="mb-1.5 flex justify-between text-xs text-muted"><span>{ready ? t("ifReady") : t("ifLeft").replace("{what}", "")}</span>{ready ? <b className="text-ok">✓</b> : <b className="text-bad">{leftText}</b>}</div>
          {warns ? (
            <div className="flex gap-2">
              <button onClick={() => setWarns(null)} className="flex-1 rounded-[14px] border border-line py-3 text-sm font-semibold">{t("ifCheck")}</button>
              <button onClick={() => void send(true)} disabled={busy} className="flex-[1.4] rounded-[14px] bg-gold py-3 text-sm font-bold text-navy disabled:opacity-60">{t("ifSendAnyway")}</button>
            </div>
          ) : (
            <button onClick={() => void send(false)} disabled={!ready || busy} className={`flex w-full items-center justify-center gap-2.5 rounded-[14px] py-3.5 text-[15px] font-bold ${ready ? "bg-gold text-navy" : "bg-paper-3 text-muted"} disabled:opacity-80`}>
              <Icon name={online ? "send" : "save"} className="h-[19px] w-[19px]" />{busy ? t("ifSending") : t(online ? "ifSend" : "ifSave")}
            </button>
          )}
          {!online && <p className="mb-0 mt-2 text-center text-[11.5px] text-muted">{t("ifSaveNote")}</p>}
        </div>
      }>
      <p className="mb-2 flex items-center gap-2 px-1 text-[11.5px] text-muted"><Icon name="save" className="h-3.5 w-3.5" />{t("ifDraftKept")}</p>
      {error && <p className="mb-2.5 rounded-tile border border-bad/30 bg-bad/10 px-3 py-2.5 text-[13px] text-bad" role="alert">{error}</p>}
      {warns && (
        <div className="mb-2.5 rounded-tile border border-gold/40 bg-gold-50 px-3 py-2.5" role="alert">
          <b className="mb-1 block text-[13px] text-gold-700">{t("ifWarnTitle")}</b>
          <ul className="m-0 ps-4 text-[12.5px] text-gold-700">{warns.map((w) => <li key={w}>{w}</li>)}</ul>
        </div>
      )}

      <div className="mb-2.5 rounded-[18px] border border-line bg-paper p-3">
        <label className={label} htmlFor="if-tech">{t("ifTech")} <span className="text-bad">*</span></label>
        <input id="if-tech" className={input} value={d.technician} onChange={(e) => up({ technician: e.target.value })} autoComplete="off" />
      </div>

      {sec(1, t("ifS1"), hasCustomer, <>
        <div className="mb-2.5 flex items-center justify-between gap-3 rounded-ctl border border-line px-3 py-2.5">
          <span className="min-w-0"><b className="block text-[13.5px]">{t("ifEncT")}</b><small className="text-[11.5px] text-muted">{t("ifEncS")}</small></span>
          <button type="button" role="switch" aria-checked={d.enc} aria-label={t("ifEncT")} onClick={() => up(d.enc ? { enc: false, plan: 0, place: "", got: false } : { enc: true })}
            className={`relative h-[26px] w-[46px] flex-none rounded-full transition-soft ${d.enc ? "bg-[#2c8650]" : "bg-line"}`}>
            <span className={`absolute top-[3px] h-5 w-5 rounded-full bg-white shadow transition-all ${d.enc ? "[inset-inline-start:23px]" : "[inset-inline-start:3px]"}`} />
          </button>
        </div>
        {d.customer || d.manual ? (
          <>
            {d.customer && cust(d.customer, true)}
            {d.manual && (<>
              <label className={label} htmlFor="if-acc">{t("ifAccount")} {d.enc ? <span className="text-faint">({t("ifOptional")})</span> : <span className="text-bad">*</span>}</label>
              <input id="if-acc" className={input} inputMode="numeric" value={d.account} onChange={(e) => up({ account: e.target.value })} autoComplete="off" dir="ltr" />
              <label className={`${label} mt-2`} htmlFor="if-cn">{t("ifCustName")} {d.enc ? <span className="text-bad">*</span> : <span className="text-faint">({t("ifOptional")})</span>}</label>
              <input id="if-cn" className={input} value={d.custName} onChange={(e) => up({ custName: e.target.value })} autoComplete="off" />
            </>)}
            <button type="button" onClick={() => up({ customer: null, manual: false, account: "", custName: "" })} className="mt-2 text-[13px] font-semibold text-navy-500">{t("ifChange")}</button>
          </>
        ) : (
          <>
            <span className={label}>{t("ifNear")}</span>
            <div className="flex flex-col gap-1.5">
              {shown === null ? <p className="m-0 rounded-ctl bg-paper-2 px-3 py-2.5 text-[12.5px] text-muted">{fix ? t("ifFinding") : t("ifNoLoc")}</p> : shown.map((c) => cust(c, false))}
            </div>
            <label className="mt-2 flex items-center gap-2 rounded-ctl border-[1.5px] border-dashed border-[#c9d5e2] px-3 py-2.5">
              <Icon name="search" className="h-4 w-4 flex-none text-muted" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("ifSearch")} aria-label={t("ifSearch")} className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none" />
            </label>
            <button type="button" onClick={() => up({ manual: true, customer: null })} className="mt-2 flex w-full items-center gap-2 rounded-ctl border border-line px-3 py-2.5 text-[13px] text-muted"><Icon name="plus" className="h-4 w-4" />{t("ifManual")}</button>
          </>
        )}
        {d.enc && (
          <div className="mt-3 flex flex-col gap-2.5 rounded-ctl bg-paper-2 p-2.5">
            {!d.manual && !d.customer?.name && (<div>
              <label className={label} htmlFor="if-en">{t("ifCustName")} <span className="text-bad">*</span></label>
              <input id="if-en" className={input} value={d.custName} onChange={(e) => up({ custName: e.target.value })} autoComplete="off" />
            </div>)}
            <div>
              <label className={label} htmlFor="if-ph">{t("ifPhone")} <span className="text-faint">({t("ifOptional")})</span></label>
              <input id="if-ph" className={input} type="tel" inputMode="numeric" dir="ltr" value={d.phone} onChange={(e) => up({ phone: e.target.value })} autoComplete="off" placeholder="07XXXXXXXXX" />
              <p className="m-0 mt-1 text-[11.5px] text-muted">{t("ifPhoneH")}</p>
            </div>
            <div>
              <span className={label}>{t("ifPlan")} <span className="text-bad">*</span></span>
              <div className="grid grid-cols-3 gap-1 rounded-ctl bg-paper p-1" role="radiogroup" aria-label={t("ifPlan")}>
                {([1, 2, 3] as const).map((n) => (
                  <button key={n} type="button" role="radio" aria-checked={d.plan === n} onClick={() => up({ plan: n })}
                    className={`rounded-[9px] px-1 py-2 text-[12.5px] ${d.plan === n ? "bg-navy font-semibold text-white" : "text-muted"}`}>{t(`ifP${n}` as StringKey)}</button>
                ))}
              </div>
            </div>
            {d.plan > 0 && (
              <div>
                <span className={label}>{t("ifSched")}</span>
                {Array.from({ length: d.plan }, (_, i) => (
                  <div key={i} className={`mb-1 flex items-center gap-2 rounded-[10px] border px-2.5 py-1.5 text-[12.5px] ${i ? "border-line bg-paper" : "border-gold/50 bg-gold-50"}`}>
                    <span className="grid h-5 w-5 place-items-center rounded-full bg-navy text-[11px] font-bold text-white">{i + 1}</span>
                    <b className="flex-1 font-semibold">{i ? <>{t("ifDueOn")} <bdi dir="ltr">{dmy(plusMonths(iraqToday(), i))}</bdi></> : t("ifNowLbl")}</b>
                    <span dir="ltr">{money(plans[d.plan])}</span>
                  </div>
                ))}
              </div>
            )}
            <PlaceChoice label={t("ifPlaceQ")} value={d.place} onChange={(place) => up({ place })} />
            <label className="flex items-center gap-2.5 text-[13px]">
              <input type="checkbox" checked={d.got} onChange={(e) => up({ got: e.target.checked })} className="h-[18px] w-[18px] accent-navy" />
              <span>{t("ifGotIt")}{d.plan ? <>: <bdi dir="ltr">{money(plans[d.plan])}</bdi></> : null} <span className="text-bad">*</span></span>
            </label>
            <div>
              <label className={label} htmlFor="if-rc">{t("ifRcpt")} <span className="text-faint">({t("ifOptional")})</span></label>
              <input id="if-rc" className={input} inputMode="numeric" dir="ltr" value={d.receipt} onChange={(e) => up({ receipt: e.target.value })} autoComplete="off" />
            </div>
          </div>
        )}
        {trs.length > 0 && (
          <div className="mt-3"><span className={label}>{t("ifTransformer")}</span>
            <div className="flex flex-wrap gap-1.5">
              {trs.map((x) => (
                <button key={x.id} type="button" aria-pressed={trId === x.id} onClick={() => up({ trId: x.id })}
                  className={`rounded-full border px-3 py-1 text-[12.5px] font-semibold ${trId === x.id ? "border-navy bg-navy text-white" : "border-line bg-paper"}`}>
                  <bdi dir="ltr">{x.code}</bdi>{x.id === nearestTr && trs.length > 1 ? <span className="opacity-70"> · {t("ifNearest")}</span> : null}</button>
              ))}
            </div>
          </div>
        )}
      </>)}

      {sec(2, t("ifS2"), !!d.meterType && !!digits(d.newSerial), <>
        <span className={label}>{t("ifMeterType")} <span className="text-bad">*</span></span>
        <div className="mb-2.5 grid grid-cols-3 gap-1 rounded-ctl bg-paper-2 p-1" role="radiogroup">
          {([["single_phase", "ifSingle"], ["three_phase", "ifThree"], ["ct", "ifCt"]] as const).map(([v, k]) => (
            <button key={v} type="button" role="radio" aria-checked={d.meterType === v} onClick={() => up({ meterType: v })}
              className={`rounded-[9px] px-1 py-2 text-[12.5px] ${d.meterType === v ? "bg-paper font-semibold text-ink shadow-soft" : "text-muted"}`}>{t(k)}</button>
          ))}
        </div>
        <label className={label} htmlFor="if-os">{t("ifOldSerial")} <span className="text-faint">({t("ifOptional")})</span></label>
        <input id="if-os" className={input} inputMode="numeric" value={d.oldSerial} onChange={(e) => up({ oldSerial: e.target.value })} autoComplete="off" dir="ltr" />
        {d.customer?.meter_no && digits(d.oldSerial) === digits(d.customer.meter_no) && <p className="m-0 mt-1 text-[11.5px] text-ok">{t("ifFromData")}</p>}
        <label className={`${label} mt-2.5`} htmlFor="if-or">{t("ifOldReading")} <span className="text-faint">({t("ifOptional")})</span></label>
        <input id="if-or" className={input} inputMode="decimal" value={d.oldReading} onChange={(e) => up({ oldReading: e.target.value })} autoComplete="off" dir="ltr" />
        <label className={`${label} mt-2.5`} htmlFor="if-ns">{t("ifNewSerial")} <span className="text-bad">*</span></label>
        <input id="if-ns" className={`${input} ${digits(d.newSerial) && digits(d.newSerial).length !== 11 ? "border-gold" : ""}`} inputMode="numeric" value={d.newSerial}
          onChange={(e) => up({ newSerial: e.target.value, scanned: false })} autoComplete="off" dir="ltr" />
        {d.scanned && <p className="m-0 mt-1 flex items-center gap-1 text-[11.5px] text-ok"><Icon name="check" className="h-3 w-3" />{t("ifScanned")}</p>}
        {digits(d.newSerial) && digits(d.newSerial).length !== 11 && <p className="m-0 mt-1 text-[11.5px] text-gold-700">{t("ifWarnDigits").replace("{n}", String(digits(d.newSerial).length))}</p>}
        <button type="button" onClick={() => setScan(true)} className="mt-2 flex w-full items-center justify-center gap-2 rounded-ctl bg-navy py-3 text-sm font-semibold text-white"><Icon name="scan" className="h-[18px] w-[18px] text-gold" />{t("ifScan")}</button>
      </>)}

      {sec(3, t("ifS3"), photosLeft.length === 0 && sealOk(d.sealTop) && sealOk(d.sealBottom), (<>
        <div className="grid grid-cols-3 gap-[7px]">
          {PHOTOS.map((p) => {
            const got = photos[p.key], need = photosNeeded.includes(p.key);
            return (
              <label key={p.key} className={`relative flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-[13px] text-center text-[10.5px] ${got ? "" : "border-[1.5px] border-dashed border-[#c3cfdc] bg-paper-2 text-muted"}`}>
                {got ? <img src={got.url} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <Icon name="camera" className="h-5 w-5 text-navy-500" />}
                {got && <span className="absolute end-1 top-1 grid h-[18px] w-[18px] place-items-center rounded-full bg-ok text-white"><Icon name="check" className="h-[11px] w-[11px]" /></span>}
                <span className={got ? "absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-1 pb-1 pt-3 text-white" : "px-1"}>
                  <b className={got ? "font-semibold" : "block text-[11px] text-ink"}>{t(PHOTO_LABEL[p.key])}{need && !got ? " *" : ""}</b>{!got && <span className="block">{t("ifTake")}</span>}
                </span>
                <input type="file" accept="image/*" capture="environment" className="sr-only" aria-label={t(PHOTO_LABEL[p.key])} onChange={(e) => { void onPhoto(p.key, e.target.files?.[0]); e.target.value = ""; }} />
              </label>
            );
          })}
        </div>
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          {([["sealTop", "ifSealTopNo", "if-st"], ["sealBottom", "ifSealBottomNo", "if-sb"]] as const).map(([k, l, id]) => (
            <div key={k}>
              <label className={label} htmlFor={id}>{t(l)} <span className="text-bad">*</span></label>
              <input id={id} className={`${input} ${digits(d[k]) && !sealOk(d[k]) ? "border-gold" : ""}`} inputMode="numeric" dir="ltr" value={d[k]} onChange={(e) => up({ [k]: e.target.value })} autoComplete="off" />
            </div>
          ))}
        </div>
        {(digits(d.sealTop) && !sealOk(d.sealTop)) || (digits(d.sealBottom) && !sealOk(d.sealBottom)) ? <p className="m-0 mt-1 text-[11.5px] text-gold-700">{t("ifSealBad")}</p> : null}
      </>))}

      {sec(4, t("ifS4"), false, <textarea className={`${input} min-h-[72px]`} value={d.notes} onChange={(e) => up({ notes: e.target.value })} placeholder={t("ifNotesPh")} aria-label={t("ifNotes")} />)}
      <div className="h-2" />
      {scan && <ScanDialog onClose={() => setScan(false)} onUse={(s) => { up({ newSerial: s, scanned: true }); setScan(false); }} />}
    </Shell>
  );
}

function Shell({ title, sub, onClose, back, footer, scroller, children }: { title: string; sub: string; onClose: () => void; back: string; footer?: React.ReactNode; scroller?: React.RefObject<HTMLDivElement>; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 hidden bg-navy-900/35 md:block" onClick={onClose} />
      <div className="absolute inset-0 flex flex-col bg-paper-2 md:inset-y-0 md:start-auto md:end-0 md:w-[480px]">
        <div className="flex flex-none items-center gap-2.5 border-b border-line bg-paper p-3.5" style={{ paddingTop: "max(14px, env(safe-area-inset-top))" }}>
          <button onClick={onClose} aria-label={back} className="grid h-[34px] w-[34px] flex-none place-items-center rounded-full bg-paper-3"><Icon name="x" className="h-4 w-4" /></button>
          <span className="min-w-0 flex-1"><b className="block truncate text-base">{title}</b><span className="text-[12.5px] text-muted"><bdi>{sub}</bdi></span></span>
        </div>
        <div ref={scroller} className="min-h-0 flex-1 overflow-auto p-3">{children}</div>
        {footer}
      </div>
    </div>
  );
}
