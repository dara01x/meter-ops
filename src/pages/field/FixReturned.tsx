import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { digits, PHOTOS, readingOf, sealOk, SendFailed, type PhotoKey } from "@/data/install";
import { photoUrls, resendInstallation, type FixFields, type Reason, type ReviewRow } from "@/data/review";
import { flush, queueFix } from "@/data/outbox";
import { shrinkPhoto } from "@/lib/photo";
import { mustRetake, photoPaths } from "@/pages/review/reviewModel";

// A record the office returned (phase 20): the reason and note at the top, the photos to take again, the fields to fix,
// then "Send again". Without internet it waits in the outbox like everything else. Nothing is replaced: new photos get new
// paths and the old ones stay for the history.

const PH_LABEL: Record<PhotoKey, StringKey> = { old: "ifPhOld", new: "ifPhNew", final: "ifPhFinal", seal_top: "ifPhSealTop", seal_bottom: "ifPhSealBottom", coupon: "ifPhCoupon" };
export const REASON_KEY: Record<Reason, StringKey> = { photo: "rvRPhoto", serial: "rvRSerial", customer: "rvRCustomer", reading: "rvRReading", far: "rvRFar", other: "rvROther" };
const input = "w-full rounded-ctl border-[1.5px] border-line bg-paper px-3 py-2.5 text-[15px] outline-none focus:border-navy-600";

export function FixReturned({ row, userId, onClose, onSent }: { row: ReviewRow; userId: string; onClose: () => void; onSent: (queued: boolean) => void }) {
  const { lang, t } = useLanguage();
  const clientId = useRef(crypto.randomUUID()); // one id for this fix: a retry never makes a second one
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [fresh, setFresh] = useState<Partial<Record<PhotoKey, { blob: Blob; url: string }>>>({});
  const [d, setD] = useState({ newSerial: row.new_serial, newReading: row.new_reading == null ? "" : String(row.new_reading), oldSerial: row.old_serial ?? "", oldReading: row.old_reading == null ? "" : String(row.old_reading), technician: row.technician ?? "", notes: row.notes ?? "", sealTop: row.seal_top_no ?? "", sealBottom: row.seal_bottom_no ?? "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const asked = useMemo(() => mustRetake(row), [row]);
  const photos = useMemo(() => photoPaths(row).filter((p) => p.path), [row]);
  const up = (p: Partial<typeof d>) => { setErr(null); setD((x) => ({ ...x, ...p })); };

  useEffect(() => { void photoUrls(photos.map((p) => p.path!)).then(setUrls).catch(() => {}); }, [photos]);
  useEffect(() => () => { Object.values(fresh).forEach((p) => p && URL.revokeObjectURL(p.url)); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const onPhoto = async (k: PhotoKey, f: File | undefined) => {
    if (!f) return; setErr(null);
    try { const blob = await shrinkPhoto(f); setFresh((p) => { if (p[k]) URL.revokeObjectURL(p[k]!.url); return { ...p, [k]: { blob, url: URL.createObjectURL(blob) } }; }); } catch { /* not an image */ }
  };

  const send = async () => {
    if (busy) return;
    setErr(null);
    const ns = digits(d.newSerial), os = digits(d.oldSerial), nr = readingOf(d.newReading), or = readingOf(d.oldReading);
    if (!/^\d{5,20}$/.test(ns)) return setErr(t("ifReqNew"));
    if (d.oldSerial.trim() && !/^\d{1,20}$/.test(os)) return setErr(t("ifReqOldReading"));
    if (Number.isNaN(nr) || Number.isNaN(or)) return setErr(t("ifReqOldReading"));
    if (row.source === "app" && !d.technician.trim()) return setErr(t("rvFixTechNeeded"));
    const st = digits(d.sealTop), sb = digits(d.sealBottom);
    if ((st && !sealOk(st)) || (sb && !sealOk(sb))) return setErr(t("ifSealBad"));
    const missing = asked.filter((k) => !fresh[k]);
    if (missing.length) return setErr(t("rvFixNeedPhoto").replace("{p}", missing.map((k) => t(PH_LABEL[k])).join(lang === "ar" ? "، " : ", ")));
    // Only what changed is sent.
    const fields: FixFields = {};
    if (ns !== row.new_serial) fields.new_serial = ns;
    if ((os || null) !== (row.old_serial ?? null)) fields.old_serial = os || null;
    if (nr !== (row.new_reading ?? null)) fields.new_reading = nr;
    if (or !== (row.old_reading ?? null)) fields.old_reading = or;
    if (d.technician.trim() !== (row.technician ?? "")) fields.technician = d.technician.trim();
    if ((d.notes.trim() || null) !== (row.notes ?? null)) fields.notes = d.notes.trim() || null;
    if ((st || null) !== (row.seal_top_no ?? null)) fields.seal_top_no = st || null;
    if ((sb || null) !== (row.seal_bottom_no ?? null)) fields.seal_bottom_no = sb || null;
    const blobs: Partial<Record<PhotoKey, Blob>> = {};
    for (const k of Object.keys(fresh) as PhotoKey[]) blobs[k] = fresh[k]!.blob;
    if (!Object.keys(fields).length && !Object.keys(blobs).length) return setErr(t("rvFixNoChange"));
    const input = { installationId: row.id, clientId: clientId.current, userId, fields, photos: blobs };
    const keep = async () => {
      await queueFix(userId, { installationId: row.id, clientId: clientId.current, fields, photos: blobs, bytes: Object.values(blobs).reduce((a, b) => a + (b?.size ?? 0), 0), code: row.task_id, label: row.customer_name || row.customer_account });
      void flush(userId); onSent(true);
    };
    setBusy(true);
    try {
      if (!navigator.onLine) await keep();
      else {
        try { await resendInstallation(input); onSent(false); }
        catch (e) { if (e instanceof SendFailed && e.kind === "network") await keep(); else throw e; }
      }
    } catch (e) {
      if (e instanceof SendFailed) setErr(e.kind === "duplicate" ? t("rvFixDup") : t("ifRefused").replace("{m}", e.detail));
      else setErr(t("saveFailed"));
      setBusy(false);
    }
  };

  const online = navigator.onLine;
  const reasonText = (row.return_reasons ?? []).map((r) => t(REASON_KEY[r])).join(lang === "ar" ? "، " : ", ");
  const field = (id: string, label: string, el: React.ReactNode) => <div className="mb-3"><label htmlFor={id} className="mb-1 block text-xs text-muted">{label}</label>{el}</div>;

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={t("rvFixT").replace("{c}", row.task_id)}>
      <div className="absolute inset-0 hidden bg-navy-900/35 md:block" onClick={onClose} />
      <div className="absolute inset-0 flex flex-col bg-paper-2 md:inset-y-0 md:start-auto md:end-0 md:w-[480px]">
        <div className="flex flex-none items-center gap-2.5 border-b border-line bg-paper p-3.5" style={{ paddingTop: "max(14px, env(safe-area-inset-top))" }}>
          <button onClick={onClose} aria-label={t("ifClose")} className="grid h-[34px] w-[34px] flex-none place-items-center rounded-full bg-paper-3"><Icon name="x" className="h-4 w-4" /></button>
          <span className="min-w-0 flex-1"><b className="block truncate text-base"><bdi>{t("rvFixT").replace("{c}", row.task_id)}</bdi></b><span className="text-[12.5px] text-muted"><bdi>{t("rvFixSub").replace("{n}", row.customer_name || row.customer_account)}</bdi></span></span>
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-3">
          <div className="mb-3 rounded-tile border-[1.5px] border-[#f1c4bf] bg-[#fffafa] p-3 text-[13px]">
            <b className="mb-1 block text-[14px] text-bad">{t("rvFixWhy").replace("{r}", reasonText || "—")}</b>
            {row.review_note && <p className="m-0">{row.review_note}</p>}
          </div>

          <section className="mb-3 rounded-[18px] border border-line bg-paper p-3">
            <div className="mb-1 text-[13.5px] font-bold">{t("rvFixPhotos")}</div>
            {asked.length > 0 && <p className="mb-2.5 mt-0 text-[12px] text-bad">{t("rvFixRetake").replace("{p}", asked.map((k) => t(PH_LABEL[k])).join(lang === "ar" ? "، " : ", "))}</p>}
            <div className="grid grid-cols-3 gap-[7px]">
              {PHOTOS.filter((p) => photos.some((x) => x.key === p.key) || asked.includes(p.key)).map((p) => {
                const old = photos.find((x) => x.key === p.key)?.path, now = fresh[p.key], want = asked.includes(p.key);
                const src = now?.url ?? (old ? urls[old] : undefined);
                return (
                  <label key={p.key} className={`relative flex aspect-square cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[13px] bg-navy-700 text-center text-[10.5px] ${now ? "ring-[3px] ring-ok" : want ? "ring-[3px] ring-bad" : ""}`}>
                    {src ? <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <Icon name="camera" className="h-5 w-5 text-white/60" />}
                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-1 pb-1 pt-4 font-semibold text-white">{t(PH_LABEL[p.key])}</span>
                    {(now || want) && <span className={`absolute start-1 top-1 rounded-md px-1.5 text-[9.5px] font-bold text-white ${now ? "bg-ok" : "bg-bad"}`}>{now ? t("rvFixNew") : t("rvRetake")}</span>}
                    <span className="absolute end-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/45 text-white"><Icon name="camera" className="h-3.5 w-3.5" /></span>
                    <input type="file" accept="image/*" capture="environment" className="sr-only" aria-label={`${t("rvFixTake")} ${t(PH_LABEL[p.key])}`} onChange={(e) => { void onPhoto(p.key, e.target.files?.[0]); e.target.value = ""; }} />
                  </label>
                );
              })}
            </div>
          </section>

          <section className="mb-2 rounded-[18px] border border-line bg-paper p-3">
            {field("fx-ns", t("ifNewSerial"), <input id="fx-ns" className={input} inputMode="numeric" dir="ltr" value={d.newSerial} onChange={(e) => up({ newSerial: e.target.value })} autoComplete="off" />)}
            {field("fx-nr", t("rvDNewReading"), <input id="fx-nr" className={input} inputMode="decimal" dir="ltr" value={d.newReading} onChange={(e) => up({ newReading: e.target.value })} autoComplete="off" />)}
            {field("fx-os", t("ifOldSerial"), <input id="fx-os" className={input} inputMode="numeric" dir="ltr" value={d.oldSerial} onChange={(e) => up({ oldSerial: e.target.value })} autoComplete="off" />)}
            {field("fx-or", t("ifOldReading"), <input id="fx-or" className={input} inputMode="decimal" dir="ltr" value={d.oldReading} onChange={(e) => up({ oldReading: e.target.value })} autoComplete="off" />)}
            <div className="grid grid-cols-2 gap-2">
              {field("fx-st", t("ifSealTopNo"), <input id="fx-st" className={input} inputMode="numeric" dir="ltr" value={d.sealTop} onChange={(e) => up({ sealTop: e.target.value })} autoComplete="off" />)}
              {field("fx-sb", t("ifSealBottomNo"), <input id="fx-sb" className={input} inputMode="numeric" dir="ltr" value={d.sealBottom} onChange={(e) => up({ sealBottom: e.target.value })} autoComplete="off" />)}
            </div>
            {field("fx-t", t("ifTech"), <input id="fx-t" className={input} value={d.technician} onChange={(e) => up({ technician: e.target.value })} autoComplete="off" />)}
            {field("fx-n", t("ifNotes"), <textarea id="fx-n" className={`${input} min-h-[64px]`} value={d.notes} onChange={(e) => up({ notes: e.target.value })} />)}
          </section>
        </div>
        <div className="flex-none border-t border-line bg-paper px-3 pb-3.5 pt-2.5 shadow-[0_-10px_24px_-16px_rgba(5,30,57,.4)]" style={{ paddingBottom: "max(14px, env(safe-area-inset-bottom))" }}>
          {err && <p className="mb-2 mt-0 text-[12.5px] text-bad" role="alert">{err}</p>}
          <button onClick={() => void send()} disabled={busy} className="flex w-full items-center justify-center gap-2.5 rounded-[14px] bg-gold py-3.5 text-[15px] font-bold text-navy disabled:opacity-60">
            <Icon name={online ? "send" : "save"} className="h-[19px] w-[19px]" />{busy ? t("ifSending") : t(online ? "rvFixSend" : "rvFixSave")}
          </button>
          <p className="mb-0 mt-2 text-center text-[11.5px] text-muted">{t(online ? "rvFixNote" : "rvFixNoteOff")}</p>
        </div>
      </div>
    </div>
  );
}
