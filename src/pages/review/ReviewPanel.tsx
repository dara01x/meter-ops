import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { fmtDateTime } from "@/lib/dates";
import { metresBetween, type PhotoKey } from "@/data/install";
import { installationHistory, photoUrls, recordPlace, reviewInstallation, REASONS, type Flag, type FlagKind, type HistoryItem, type Reason, type ReviewRow, type Where } from "@/data/review";
import { checkList, photoPaths, stateOf } from "./reviewModel";
import { EncPill, EqNum, StatePill } from "./ReviewBits";
import { DeleteRecord, EditRecord, MakeEncroachment } from "./OfficeTools";
import { PhotoEdit } from "./PhotoEdit";

const MiniMap = lazy(() => import("./MiniMap"));
const toolBtn = "inline-flex items-center gap-1.5 rounded-ctl border border-line bg-paper px-3 py-1.5 text-[12.5px] font-semibold disabled:opacity-60";

type TabKey = "photos" | "checks" | "history";
const PH_LABEL: Record<PhotoKey, StringKey> = { old: "ifPhOld", new: "ifPhNew", final: "ifPhFinal", seal_top: "ifPhSealTop", seal_bottom: "ifPhSealBottom", coupon: "ifPhCoupon" };
const REASON_KEY: Record<Reason, StringKey> = { photo: "rvRPhoto", serial: "rvRSerial", customer: "rvRCustomer", reading: "rvRReading", far: "rvRFar", other: "rvROther" };
const FLAG_KEY: Record<FlagKind, StringKey> = { serial: "rvFSerial", account: "rvFAccount", far: "rvFFar", gps: "rvFGps", other: "rvFOther", hour: "rvFHour", late: "rvFLate", work: "rvFWork", area: "rvFArea" };
const PASS_KEY: Record<FlagKind, StringKey> = { serial: "rvPSerial", account: "rvPAccount", far: "rvPFar", gps: "rvPGps", other: "rvPOther", hour: "rvPHour", late: "rvPLate", work: "rvPWork", area: "rvPArea" };
const TYPE_KEY = { single_phase: "ifSingle", three_phase: "ifThree", ct: "ifCt" } as const;
const FIELD_KEY: Record<string, StringKey> = { new_serial: "rvFldNewSerial", old_serial: "rvFldOldSerial", new_reading: "rvFldNewReading", old_reading: "rvFldOldReading", technician: "rvFldTech", meter_type: "rvFldType", notes: "rvFldNotes",
  customer_account: "rvFldAccount", customer_name: "rvFldName", seal_top_no: "rvFldSealTop", seal_bottom_no: "rvFldSealBottom", team: "rvFldTeam", area: "rvFldArea", feeder: "rvFldFeeder", transformer: "rvFldTransformer" };
const ACT_KEY = { sent: "rvHSent", accepted: "rvHAccepted", returned: "rvHReturned", sent_again: "rvHSentAgain", reopened: "rvHReopened", edited: "rvHEdited" } as const;

/** The warning written out: "86 m from the customer". */
export function flagText(t: (k: StringKey) => string, f: Flag): string {
  const key = f.k === "late" && f.min == null ? "rvFLateLong" : FLAG_KEY[f.k];
  return t(key).replace("{n}", String(f.n ?? "")).replace("{m}", String(f.m ?? "")).replace("{min}", String(f.min ?? "")).replace("{code}", f.code ?? "").replace("{at}", f.at ?? "");
}

type Props = {
  row: ReviewRow; position: string; hasPrev: boolean; hasNext: boolean; canAct: boolean; teams: string[];
  onPrev: () => void; onNext: () => void; onClose: () => void; onDone: (r: ReviewRow, kind: "approved" | "returned") => void; onStale: () => void;
  /** Phase 31: a record edited or turned into encroachment (reload), or deleted (it leaves the list). */
  onChanged: (msg: string) => void; onDeleted: (r: ReviewRow, msg: string) => void;
};

// One record for the reviewer: photos and map, the checks, the history, and Accept / Return with a reason.
// Computer: a panel beside the list. Phone: a full screen with the buttons pinned at the foot.
export function ReviewPanel({ row, position, hasPrev, hasNext, canAct, teams, onPrev, onNext, onClose, onDone, onStale, onChanged, onDeleted }: Props) {
  const { lang, t } = useLanguage();
  const [tab, setTab] = useState<TabKey>("photos");
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [place, setPlace] = useState<Where | null>(null);
  const [hist, setHist] = useState<HistoryItem[] | null>(null);
  const [zoom, setZoom] = useState<number | null>(null);
  const [returning, setReturning] = useState(false);
  const [reasons, setReasons] = useState<Reason[]>([]);
  const [retake, setRetake] = useState<PhotoKey[]>([]);
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tool, setTool] = useState<"edit" | "enc" | "del" | null>(null);
  const [editPhoto, setEditPhoto] = useState<PhotoKey | null>(null);

  const all = useMemo(() => photoPaths(row), [row]);
  const photos = useMemo(() => all.filter((p) => p.path), [all]);
  const checks = useMemo(() => checkList(row), [row]);
  const warns = row.checks.length;
  const st = stateOf(row);
  const install = useMemo(() => ({ lat: row.latitude, lng: row.longitude }), [row.latitude, row.longitude]);
  const dist = place?.customer ? metresBetween(install, place.customer) : null;

  useEffect(() => { void photoUrls(photos.map((p) => p.path!)).then((u) => setUrls((x) => ({ ...x, ...u }))).catch(() => {}); }, [photos]);
  useEffect(() => { void recordPlace(row).then(setPlace).catch(() => setPlace({ customer: null, transformer: null })); }, [row]);
  useEffect(() => { setHist(null); }, [row]); // edited: the history has a new line
  useEffect(() => { if (tab === "history" && !hist) void installationHistory(row.id).then(setHist).catch(() => setHist([])); }, [tab, hist, row.id]);
  useEffect(() => {
    const old = (hist ?? []).flatMap((h) => Object.entries(h.changes ?? {}).filter(([k]) => k.startsWith("photo_")).flatMap(([, v]) => v)).filter((x): x is string => typeof x === "string");
    if (old.length) void photoUrls(old).then((u) => setUrls((x) => ({ ...x, ...u }))).catch(() => {});
  }, [hist]);

  const act = async (accept: boolean) => {
    if (busy) return;
    if (!accept) {
      if (!reasons.length) return setErr(t("rvRetNeedReason"));
      if (reasons.includes("other") && !note.trim()) return setErr(t("rvRetNeedNote"));
    }
    setBusy(true); setErr(null);
    try { await reviewInstallation(row.id, accept, accept ? [] : reasons, note, accept ? [] : retake); onDone(row, accept ? "approved" : "returned"); }
    catch { onStale(); setBusy(false); setReturning(false); }
  };

  // Keyboard: A accept, R return, arrows browse, Esc closes the picture, then the form, then the panel.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (tool || editPhoto) return; // the open tool panel has the keyboard
      const el = e.target as HTMLElement | null;
      if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) { if (e.key === "Escape") el.blur(); return; }
      const rtl = document.documentElement.dir === "rtl";
      if (zoom !== null) {
        if (e.key === "Escape") setZoom(null);
        else if (e.key === (rtl ? "ArrowLeft" : "ArrowRight")) setZoom((z) => (z! < photos.length - 1 ? z! + 1 : 0));
        else if (e.key === (rtl ? "ArrowRight" : "ArrowLeft")) setZoom((z) => (z! > 0 ? z! - 1 : photos.length - 1));
        return;
      }
      if (e.key === "Escape") { if (returning) setReturning(false); else onClose(); }
      else if (e.key === (rtl ? "ArrowLeft" : "ArrowRight")) { if (hasNext) onNext(); }
      else if (e.key === (rtl ? "ArrowRight" : "ArrowLeft")) { if (hasPrev) onPrev(); }
      else if (canAct && !returning && (e.key === "a" || e.key === "A") && row.status !== "approved") void act(true);
      else if (canAct && !returning && (e.key === "r" || e.key === "R") && row.status !== "returned") setReturning(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const kv: [string, React.ReactNode][] = [
    [t("rvDNewSerial"), <><EqNum v={row.new_serial} />{row.new_serial_scanned && <small className="ms-1 text-muted">{t("rvDScanned")}</small>}</>],
    [t("rvDOldSerial"), <EqNum v={row.old_serial} />],
    [t("rvDOldReading"), row.old_reading ?? "—"], [t("rvDNewReading"), row.new_reading ?? "—"],
    [t("rvDTech"), row.technician || "—"], [t("rvDType"), t(TYPE_KEY[row.meter_type])],
    [t("rvDAccount"), <EqNum v={row.customer_account} />], [t("rvDTransformer"), <bdi>{row.transformer || "—"}</bdi>],
    [t("rvDTop"), <EqNum v={row.seal_top_no} />], [t("rvDBottom"), <EqNum v={row.seal_bottom_no} />],
    ...(row.is_encroachment ? [[t("rvDPhone"), row.customer_phone ? <EqNum v={row.customer_phone} /> : t("rvNoPhone")] as [string, React.ReactNode]] : []),
    [t("rvDCaptured"), row.captured_at ? <bdi>{fmtDateTime(row.captured_at)}</bdi> : "—"], [t("rvDArrived"), <bdi>{fmtDateTime(row.submitted_at)}</bdi>],
    [t("rvDAccuracy"), row.gps_accuracy_m != null ? <bdi>±{Math.round(row.gps_accuracy_m)} m</bdi> : "—"], [t("rvDArea"), <bdi>{row.area}</bdi>],
  ];

  const tile = (p: { key: PhotoKey; path: string | null }, i: number) => {
    const on = retake.includes(p.key), asked = row.status === "returned" && row.retake_photos?.includes(p.key);
    return (
      <div key={p.key} className="relative">
      <button type="button" onClick={() => (returning ? setRetake((r) => (on ? r.filter((x) => x !== p.key) : [...r, p.key])) : setZoom(i))}
        aria-pressed={returning ? on : undefined} aria-label={t(PH_LABEL[p.key])}
        className={`relative block aspect-[4/3] w-full overflow-hidden rounded-[11px] bg-navy-700 text-start ${on ? "ring-[3px] ring-bad" : asked ? "ring-[3px] ring-[#e8a79f]" : ""}`}>
        {urls[p.path!] ? <img src={urls[p.path!]} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" /> : <span className="absolute inset-0 animate-pulse bg-navy-600" />}
        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 to-transparent px-1.5 pb-1 pt-4 text-[10.5px] font-semibold text-white">{t(PH_LABEL[p.key])}</span>
        {(on || asked) && <span className="absolute start-1.5 top-1.5 rounded-md bg-bad px-1.5 text-[9.5px] font-bold text-white">{t("rvRetake")}</span>}
      </button>
      {canAct && !returning && <button type="button" onClick={() => setEditPhoto(p.key)} aria-label={`${t("rvPhEdit")}: ${t(PH_LABEL[p.key])}`} title={t("rvPhEdit")}
        className="absolute end-1 top-1 grid h-8 w-8 place-items-center rounded-full bg-paper text-navy shadow-card"><Icon name="pencil" className="h-3.5 w-3.5" /></button>}
      </div>
    );
  };
  // A missing photo: the reviewer can add it.
  const addTile = (k: PhotoKey) => (
    <button key={k} type="button" onClick={() => setEditPhoto(k)} className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-0.5 rounded-[11px] border-2 border-dashed border-line text-center text-[10.5px] font-semibold text-navy-600">
      <Icon name="plus" className="h-5 w-5" />{t("rvPhAdd")}<span className="font-normal text-muted">{t(PH_LABEL[k])}</span></button>
  );

  const photosView = (
    <>
      {returning && <p className="mb-2 text-[12.5px] font-semibold text-muted">{t("rvRetPhotos")}</p>}
      <div className="grid grid-cols-3 gap-1.5">{photos.map(tile)}{canAct && all.filter((p) => !p.path).map((p) => addTile(p.key))}</div>
    </>
  );
  const mapView = (
    <div className="mt-2.5">
      <Suspense fallback={<div className="h-[170px] animate-pulse rounded-[13px] bg-paper-3" />}>
        {place && place.customer ? <MiniMap install={install} customer={place.customer} transformer={place.transformer} label={dist != null ? `${dist} m` : null} />
          : place ? <><MiniMap install={install} customer={null} transformer={place.transformer} /><p className="mt-1 text-[11.5px] text-muted">{t("rvNoMap")}</p></> : <div className="h-[170px] animate-pulse rounded-[13px] bg-paper-3" />}
      </Suspense>
      <div className="mt-1.5 flex flex-wrap gap-3 text-[11px] text-muted">
        <span><i className="me-1 inline-block h-2 w-2 rounded-full bg-[#2f6db3]" />{t("rvLegCustomer")}</span>
        <span><i className="me-1 inline-block h-2 w-2 rounded-full bg-gold" />{t("rvLegInstall")}</span>
        <span><i className="me-1 inline-block h-2 w-2 rounded-[2px] bg-navy" />{t("rvLegTr")}</span>
      </div>
    </div>
  );
  const kvView = (
    <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5 text-[12.5px]">
      {kv.map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-[11px] text-muted">{k}</dt><dd className="m-0 truncate font-semibold">{v}</dd></div>)}
      {row.seal_from_photo && <div className="col-span-2"><span className="rounded-full bg-gold-50 px-2 py-0.5 text-[11.5px] font-semibold text-gold-700">{t("rvFromPhoto")}</span></div>}
      {row.notes && <div className="col-span-2"><dt className="text-[11px] text-muted">{t("rvDNotes")}</dt><dd className="m-0 font-semibold">{row.notes}</dd></div>}
      {row.review_note && row.status !== "pending" && <div className="col-span-2"><dt className="text-[11px] text-muted">{t("rvDReviewNote")}</dt><dd className="m-0 font-semibold">{row.review_note}</dd></div>}
    </dl>
  );

  const checksView = (
    <>
      <div className="mb-1.5 text-xs font-bold text-muted">{t("rvChecksT")}</div>
      <div className="mb-1.5 flex items-start gap-2.5 rounded-xl bg-[#f6fbf8] px-2.5 py-2 text-[12.5px]">
        <span className="grid h-[22px] w-[22px] flex-none place-items-center rounded-[7px] bg-[#e5f3ea] text-[#1b7f4b]"><Icon name="check" className="h-3.5 w-3.5" /></span>
        <b className="font-semibold">{t("rvCkHard")}</b>
      </div>
      {checks.map(({ kind, flag }) => (
        <div key={kind} className={`mb-1.5 flex items-start gap-2.5 rounded-xl px-2.5 py-2 text-[12.5px] ${flag ? "bg-[#fffbf2]" : "bg-[#f6fbf8]"}`}>
          <span className={`grid h-[22px] w-[22px] flex-none place-items-center rounded-[7px] ${flag ? "bg-[#fbf1de] text-[#8a5f13]" : "bg-[#e5f3ea] text-[#1b7f4b]"}`}><Icon name={flag ? "alert" : "check"} className="h-3.5 w-3.5" /></span>
          <b className="font-semibold">{flag ? flagText(t, flag) : t(kind === "account" && row.is_encroachment && !row.customer_account ? "rvPAccountEnc" : PASS_KEY[kind])}</b>
        </div>
      ))}
    </>
  );

  const thumb = (path: unknown, l: StringKey) => (
    <span className="block"><span className="text-[11px] text-muted">{t(l)}</span>
      {typeof path === "string" ? <a href={urls[path]} target="_blank" rel="noopener noreferrer" className="mt-0.5 block aspect-[4/3] overflow-hidden rounded-[9px] bg-paper-3">{urls[path] && <img src={urls[path]} alt={t(l)} loading="lazy" className="h-full w-full object-cover" />}</a>
        : <span className="mt-0.5 grid aspect-[4/3] place-items-center rounded-[9px] border border-dashed border-line text-[11px] text-muted">{t("rvPhNone")}</span>}</span>
  );
  const fieldName = (k: string) => (k.startsWith("photo_") ? `${t("rvFldPhoto")}: ${t(PH_LABEL[k.slice(6) as PhotoKey] ?? "rvFldOther")}` : FIELD_KEY[k] ? t(FIELD_KEY[k]) : `${t("rvFldOther")} ${k}`);
  const historyView = !hist ? <p className="text-sm text-muted">{t("loading")}</p> : (
    <ol className="relative m-0 list-none ps-[18px]">
      <span className="absolute inset-y-1.5 start-[5px] w-0.5 bg-line" />
      {hist.map((h) => (
        <li key={h.id} className="relative mb-3 text-[12.5px]">
          <i className={`absolute -start-[17px] top-[5px] h-2.5 w-2.5 rounded-full border-2 bg-white ${h.action === "accepted" ? "border-ok bg-ok" : h.action === "returned" ? "border-bad" : "border-navy-200"}`} />
          <b className="font-semibold">{t(ACT_KEY[h.action])}</b>{h.by && <span className="text-muted"> · {t("rvHBy").replace("{n}", h.by)}</span>}
          <small className="block text-[11.5px] text-muted"><bdi>{fmtDateTime(h.at)}</bdi></small>
          {h.reasons && h.reasons.length > 0 && <small className="block text-[12px] text-bad">{h.reasons.map((r) => t(REASON_KEY[r])).join(lang === "ar" ? "، " : ", ")}</small>}
          {h.photos && h.photos.length > 0 && <small className="block text-[12px] text-muted">{t("rvHPhotos").replace("{p}", h.photos.map((p) => t(PH_LABEL[p])).join(lang === "ar" ? "، " : ", "))}</small>}
          {h.note && <small className="block text-[12px]">{h.note}</small>}
          {h.changes && Object.entries(h.changes).map(([k, [a, b]]) => (
            <small key={k} className="block text-[11.5px] text-muted">{fieldName(k)}{!k.startsWith("photo_") && <>: <bdi>{String(a ?? "—")}</bdi> → <bdi>{String(b ?? "—")}</bdi></>}
              {k.startsWith("photo_") && <span className="mt-1 grid max-w-[260px] grid-cols-2 gap-2">{thumb(a, "rvPhBefore")}{thumb(b, "rvPhAfter")}</span>}</small>
          ))}
        </li>
      ))}
    </ol>
  );

  const returnView = (
    <>
      <div className="mb-2 text-xs font-bold text-muted">{t("rvRetReason")}</div>
      <div className="flex flex-wrap gap-1.5">
        {REASONS.map((r) => {
          const on = reasons.includes(r);
          return <button key={r} type="button" aria-pressed={on} onClick={() => { setErr(null); setReasons((x) => (on ? x.filter((y) => y !== r) : [...x, r])); }}
            className={`rounded-full border-[1.5px] px-3 py-1.5 text-[12.5px] ${on ? "border-bad bg-[#fbe9e7] font-semibold text-bad" : "border-line bg-paper"}`}>{t(REASON_KEY[r])}</button>;
        })}
      </div>
      <div className="mb-2 mt-4 text-xs font-bold text-muted">{t("rvRetPhotos")}</div>
      <div className="grid grid-cols-3 gap-1.5">{photos.map(tile)}</div>
      <div className="mb-1.5 mt-4 text-xs font-bold text-muted">{t("rvRetNote")}</div>
      <textarea value={note} onChange={(e) => { setNote(e.target.value); setErr(null); }} rows={3} maxLength={500} aria-label={t("rvRetNote")}
        className="w-full rounded-ctl border-[1.5px] border-line bg-paper p-2.5 text-[13.5px] outline-none focus:border-navy-600" />
      <p className="mt-1 text-[11.5px] text-muted">{t("rvRetNoteHint")}</p>
    </>
  );

  const tabs: [TabKey, StringKey][] = [["photos", "rvTabPhotos"], ["checks", "rvTabChecks"], ["history", "rvTabHistory"]];
  const cust = row.customer_name || row.customer_account || "—";
  const code = row.task_id;

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-paper md:static md:z-auto md:h-full md:rounded-card md:border md:border-line md:shadow-card" role="dialog" aria-label={cust}>
      <div className="flex-none border-b border-line px-4 pb-2.5 pt-3" style={{ paddingTop: "max(12px, env(safe-area-inset-top))" }}>
        <div className="flex items-center gap-2">
          <button onClick={onClose} aria-label={t("rvClosePanel")} className="grid h-8 w-8 flex-none place-items-center rounded-full bg-[#e1e7ef] md:hidden"><Icon name="arrow" className="h-4 w-4 -scale-x-100 rtl:scale-x-100" /></button>
          <b className="min-w-0 flex-1 truncate text-base"><bdi>{cust}</bdi></b>
          <StatePill state={st} />
          <span className="flex gap-1">
            <button onClick={onPrev} disabled={!hasPrev} aria-label={t("rvPrev")} className="grid h-7 w-7 place-items-center rounded-[9px] border border-line disabled:opacity-35"><Icon name="arrow" className="h-3.5 w-3.5 -scale-x-100 rtl:scale-x-100" /></button>
            <button onClick={onNext} disabled={!hasNext} aria-label={t("rvNext")} className="grid h-7 w-7 place-items-center rounded-[9px] border border-line disabled:opacity-35"><Icon name="arrow" className="h-3.5 w-3.5 rtl:-scale-x-100" /></button>
          </span>
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[12px] text-muted"><bdi>{code}</bdi><span>·</span><bdi>{row.team}</bdi><span>·</span><bdi dir="ltr">{position}</bdi>{row.is_encroachment && <span className="ms-1"><EncPill /></span>}</div>
        {!returning && (
          <div className="mt-2.5 flex gap-0.5 rounded-[11px] bg-[#eef1f6] p-[3px]" role="tablist">
            {tabs.map(([k, l]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                className={`flex flex-1 items-center justify-center gap-1 rounded-[9px] px-1 py-1.5 text-[12.5px] ${tab === k ? "bg-paper font-semibold shadow-[0_1px_3px_rgba(5,30,57,.14)]" : "text-muted"}`}>
                {t(l)}{k === "checks" && warns > 0 && <b className="rounded-full bg-[#fbf1de] px-1.5 text-[11px] text-[#8a5f13]">{warns}</b>}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-auto px-4 py-3 pb-28 md:pb-3">
        {returning ? returnView : tab === "photos" ? <>{photosView}{mapView}{kvView}</> : tab === "checks" ? checksView : historyView}
      </div>

      {canAct && (
        <div className="fixed inset-x-0 bottom-0 z-10 flex flex-none flex-wrap items-center gap-2 border-t border-line bg-paper px-4 py-3 md:static" style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}>
          {err && <p className="m-0 w-full text-[12.5px] text-bad" role="alert">{err}</p>}
          {returning ? (
            <>
              <button disabled={busy} onClick={() => void act(false)} className="inline-flex flex-1 items-center justify-center gap-2 rounded-ctl bg-bad px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"><Icon name="x" className="h-4 w-4" />{t("rvRetGo").replace("{team}", row.team)}</button>
              <button disabled={busy} onClick={() => { setReturning(false); setErr(null); setRetake([]); }} className="rounded-ctl border border-line px-4 py-2.5 text-sm">{t("cancel")}</button>
            </>
          ) : (
            <>
              {row.status !== "approved" && <button disabled={busy} onClick={() => void act(true)} className="inline-flex flex-1 items-center justify-center gap-2 rounded-ctl bg-ok px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60 md:flex-none"><Icon name="check" className="h-4 w-4" />{t("rvAccept")}</button>}
              {row.status !== "returned" && <button disabled={busy} onClick={() => { setReturning(true); setErr(null); }} className="inline-flex flex-1 items-center justify-center gap-2 rounded-ctl border-[1.5px] border-[#e9a39b] bg-paper px-4 py-2.5 text-sm font-semibold text-bad md:flex-none"><Icon name="arrow" className="h-4 w-4 -scale-x-100 rtl:scale-x-100" />{t("rvReturn")}</button>}
              <span className="ms-auto hidden max-w-[150px] text-end text-[10.5px] leading-tight text-muted md:block">{t("rvKeys")}</span>
              <div className="flex w-full flex-wrap gap-1.5">
                <button disabled={busy} onClick={() => setTool("edit")} className={toolBtn}><Icon name="pencil" className="h-3.5 w-3.5" />{t("rvEdit")}</button>
                {!row.is_encroachment && <button disabled={busy} onClick={() => setTool("enc")} className={toolBtn}><Icon name="house" className="h-3.5 w-3.5" />{t("rvMakeEnc")}</button>}
                <button disabled={busy} onClick={() => setTool("del")} className={`${toolBtn} text-bad`}><Icon name="trash" className="h-3.5 w-3.5" />{t("rvDelete")}</button>
              </div>
            </>
          )}
        </div>
      )}

      {tool === "edit" && <EditRecord row={row} teams={teams} onClose={() => setTool(null)} onSaved={(m) => { setTool(null); onChanged(m); }} />}
      {tool === "enc" && <MakeEncroachment row={row} onClose={() => setTool(null)} onSaved={(m) => { setTool(null); onChanged(m); }} />}
      {tool === "del" && <DeleteRecord row={row} onClose={() => setTool(null)} onDeleted={(m) => { setTool(null); onDeleted(row, m); }} />}

      {editPhoto && <PhotoEdit key={editPhoto} recordId={row.id} photo={editPhoto} label={PH_LABEL[editPhoto]} path={all.find((p) => p.key === editPhoto)!.path} url={urls[all.find((p) => p.key === editPhoto)!.path ?? ""]}
        onClose={() => setEditPhoto(null)} onSaved={(m) => { setEditPhoto(null); onChanged(m); }} />}

      {zoom !== null && photos[zoom] && (
        <div className="fixed inset-0 z-[60] flex flex-col bg-black/90" role="dialog" aria-modal="true" aria-label={t(PH_LABEL[photos[zoom].key])} onClick={() => setZoom(null)}>
          <div className="flex items-center justify-between px-4 py-3 text-white">
            <b>{t(PH_LABEL[photos[zoom].key])} <span className="text-sm font-normal opacity-70" dir="ltr">{zoom + 1}/{photos.length}</span></b>
            <button aria-label={t("rvClosePanel")} className="grid h-9 w-9 place-items-center rounded-full bg-white/15"><Icon name="x" className="h-5 w-5" /></button>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center p-2" onClick={(e) => e.stopPropagation()}>
            {urls[photos[zoom].path!] && <img src={urls[photos[zoom].path!]} alt="" className="max-h-full max-w-full object-contain" onClick={() => setZoom(null)} />}
            <button onClick={() => setZoom((z) => (z! > 0 ? z! - 1 : photos.length - 1))} aria-label={t("rvPrev")} className="absolute start-2 grid h-10 w-10 place-items-center rounded-full bg-white/20 text-white"><Icon name="arrow" className="h-5 w-5 -scale-x-100 rtl:scale-x-100" /></button>
            <button onClick={() => setZoom((z) => (z! < photos.length - 1 ? z! + 1 : 0))} aria-label={t("rvNext")} className="absolute end-2 grid h-10 w-10 place-items-center rounded-full bg-white/20 text-white"><Icon name="arrow" className="h-5 w-5 rtl:-scale-x-100" /></button>
          </div>
        </div>
      )}
    </div>
  );
}
