import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { usePerson } from "@/app/session";
import { shrinkPhoto } from "@/lib/photo";
import type { PhotoKey } from "@/data/install";
import { changePhoto, MUST_HAVE } from "@/data/review";
import { Panel, ghostBtn } from "@/pages/users/Panel";

// Client edit 2026-12-26 (Omed): replace a photo on a record, add a missing one, or delete one. The old photo stays in the
// record's history. The new meter and house photos can only be replaced. The database checks the role and the rules.

type Props = { recordId: string; photo: PhotoKey; label: StringKey; path: string | null; url: string | undefined; onClose: () => void; onSaved: (msg: string) => void };

export function PhotoEdit({ recordId, photo, label, path, url, onClose, onSaved }: Props) {
  const { t } = useLanguage();
  const { id: me } = usePerson();
  const file = useRef<HTMLInputElement>(null);
  const [fresh, setFresh] = useState<{ blob: Blob; url: string } | null>(null);
  const [sure, setSure] = useState(false);
  const [msg, setMsg] = useState<string | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => () => { if (fresh) URL.revokeObjectURL(fresh.url); }, [fresh]);

  const pick = async (f: File | undefined) => {
    if (!f) return;
    setMsg(null); setSure(false);
    try { const blob = await shrinkPhoto(f); setFresh({ blob, url: URL.createObjectURL(blob) }); } catch { setMsg(t("rvPhBad")); }
  };
  const send = async (blob: Blob | null) => {
    if (busy) return;
    setBusy(true); setMsg(null);
    const r = await changePhoto(recordId, photo, path, blob, me);
    setBusy(false);
    if (r !== "ok") return setMsg(t(r === "stale" ? "rvPhStale" : "saveFailed"));
    onSaved(t(blob ? "rvPhSaved" : "rvPhDeleted"));
  };
  const frame = "relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-paper-3";
  return (
    <Panel title={t(label)} onClose={onClose}
      foot={<><button disabled={busy || !fresh} onClick={() => void send(fresh!.blob)} className="inline-flex flex-1 items-center justify-center gap-2 rounded-ctl bg-ok py-3 text-sm font-semibold text-white disabled:opacity-50"><Icon name="check" className="h-4 w-4" />{t("rvPhSave")}</button><button onClick={onClose} className={ghostBtn}>{t("cancel")}</button></>}>
      <div className="grid grid-cols-2 gap-3">
        <div><b className="mb-1.5 block text-[12.5px] text-muted">{t("rvPhNow")}</b>
          <div className={frame}>{path ? url && <a href={url} target="_blank" rel="noopener noreferrer"><img src={url} alt={t("rvPhNow")} className="absolute inset-0 h-full w-full object-cover" /></a> : <span className="absolute inset-0 grid place-items-center p-2 text-center text-[12.5px] text-muted">{t("rvPhNone")}</span>}</div></div>
        <div><b className={`mb-1.5 block text-[12.5px] ${fresh ? "text-ok" : "text-muted"}`}>{t("rvPhNew")}</b>
          <button type="button" onClick={() => file.current?.click()} aria-label={t("rvPhPick")} className={`${frame} ${fresh ? "ring-[3px] ring-ok" : "border-2 border-dashed border-line"}`}>
            {fresh ? <img src={fresh.url} alt={t("rvPhNew")} className="absolute inset-0 h-full w-full object-cover" /> : <span className="absolute inset-0 grid place-items-center text-navy-600"><Icon name="plus" className="h-7 w-7" /></span>}</button></div>
      </div>
      <input ref={file} type="file" accept="image/*" className="sr-only" aria-label={t("rvPhPick")} tabIndex={-1} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
      <button type="button" disabled={busy} onClick={() => file.current?.click()} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-ctl border border-line bg-paper px-4 text-sm font-semibold"><Icon name="upload" className="h-4 w-4" />{t(fresh ? "rvPhOther" : "rvPhPick")}</button>
      {path && !MUST_HAVE.includes(photo) && (sure
        ? <div className="flex flex-col gap-2 rounded-xl bg-[#fbe9e7] p-3 text-[13px]"><b className="text-bad">{t("rvPhSure")}</b>
            <div className="flex gap-2"><button type="button" disabled={busy} onClick={() => void send(null)} className="min-h-10 flex-1 rounded-ctl bg-bad px-3 text-[13px] font-semibold text-white disabled:opacity-60">{t("rvPhDelGo")}</button><button type="button" onClick={() => setSure(false)} className="min-h-10 rounded-ctl border border-line bg-paper px-4 text-[13px]">{t("rvPhKeep")}</button></div></div>
        : <button type="button" disabled={busy} onClick={() => setSure(true)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-ctl border-[1.5px] border-[#e9a39b] bg-paper px-4 text-sm font-semibold text-bad"><Icon name="trash" className="h-4 w-4" />{t("rvPhDel")}</button>)}
      {path && <p className="m-0 rounded-xl bg-[#fdf6ea] px-3 py-2.5 text-[12.5px]">{t("rvPhKept")}</p>}
      {msg && <p className="m-0 rounded-ctl bg-[#fbe9e7] px-3 py-2 text-[12.5px] text-bad" role="alert">{msg}</p>}
    </Panel>
  );
}
