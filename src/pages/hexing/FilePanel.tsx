import { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { fmtDateTime } from "@/lib/dates";
import { cancelFile, getFile, type FileDetail, type FileStatus, type HexFile, type MeterState } from "@/data/hexing";
import { teamCounts } from "./hexingModel";

const STATUS: Record<FileStatus, [StringKey, string]> = {
  waiting: ["hxStWaiting", "bg-[#e8f0fa] text-[#1d5a9c]"],
  cancelled: ["hxStCancelled", "bg-paper-3 text-muted"],
  done: ["hxStDone", "bg-[#e5f3ea] text-ok"],
};
export function FileStatusPill({ status }: { status: FileStatus }) {
  const { t } = useLanguage();
  const [k, c] = STATUS[status];
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${c}`}>{t(k)}</span>;
}
const STATE: Record<Exclude<MeterState, "same">, StringKey> = { changed: "hxStateChanged", not_accepted: "hxStateNotAccepted" };

type Props = {
  file: HexFile; names: Record<string, string>; canAct: boolean; wide: boolean;
  onClose: () => void; onDownload: () => void; onCancelled: (d: FileDetail) => void;
};

// One file: teams, meters that changed since, the meters, download again, cancel with a reason.
export function FilePanel({ file, names, canAct, wide, onClose, onDownload, onCancelled }: Props) {
  const { t } = useLanguage();
  const [d, setD] = useState<FileDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    getFile(file.id).then((x) => { if (live) setD(x); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [file.id]);

  const teams = useMemo(() => (d ? teamCounts(d.meters) : []), [d]);
  const off = useMemo(() => (d ? d.meters.filter((m) => m.state !== "same") : []), [d]);
  const by = (id: string | null) => (id && names[id]) || "—";

  const cancel = async () => {
    if (!reason.trim()) return setErr(t("hxCancelNeedReason"));
    setBusy(true); setErr(null);
    try { onCancelled(await cancelFile(file.id, reason)); }
    catch (e) { setErr(t("hxMakeFailed").replace("{m}", e instanceof Error ? e.message : "")); setBusy(false); }
  };

  const shell = wide ? "flex h-full flex-col overflow-hidden rounded-card border border-line bg-paper shadow-card" : "fixed inset-0 z-40 flex flex-col bg-paper";
  return (
    <section className={shell} aria-label={file.code}>
      <div className="flex items-start gap-2 border-b border-line px-4 py-3">
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2"><b className="text-[17px]"><bdi>{file.code}</bdi></b><FileStatusPill status={file.status} /></span>
          <small className="block text-[12.5px] text-muted">{t("hxMadeBy").replace("{n}", String(file.meter_count)).replace("{p}", by(file.made_by)).replace("{d}", fmtDateTime(file.made_at))}</small>
        </span>
        <button type="button" onClick={onClose} aria-label={t("ifClose")} className="grid h-8 w-8 flex-none place-items-center rounded-full bg-paper-3"><Icon name="x" className="h-4 w-4" /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {file.status === "cancelled" && (
          <div className="mb-3 rounded-xl bg-paper-2 p-3 text-[13px]"><b className="block">{t("hxCancelledBy").replace("{p}", by(file.cancelled_by)).replace("{d}", file.cancelled_at ? fmtDateTime(file.cancelled_at) : "")}</b><bdi>{file.cancel_reason}</bdi></div>
        )}
        {failed ? <p className="text-sm text-bad">{t("hxLoadFailed")}</p> : !d ? <p className="text-sm text-muted">{t("loading")}</p> : (
          <>
            <div className="mb-3 flex flex-wrap gap-2">
              {teams.map(([x, n]) => <span key={x} className="min-w-[84px] flex-1 rounded-xl bg-paper-2 px-3 py-2 text-[12px] text-muted"><b className="block text-[18px] text-ink">{n}</b><bdi>{x}</bdi></span>)}
            </div>
            {file.status !== "cancelled" && off.length > 0 && (
              <div className="mb-3 flex gap-2.5 rounded-xl bg-[#fdf6ea] p-2.5 text-[13px]">
                <span className="grid h-6 w-6 flex-none place-items-center rounded-full bg-[#fbe7c2] text-[#8a5f13]"><Icon name="alert" className="h-3.5 w-3.5" /></span>
                <span><b className="block">{t("hxChangedN").replace("{n}", String(off.length))}</b><small className="text-[12px] text-muted">{t("hxChangedBack")}</small></span>
              </div>
            )}
            <div className="mb-1.5 text-[12px] font-semibold text-muted">{t("hxMetersIn")}</div>
            {d.meters.map((m) => (
              <div key={m.installation_id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-b border-line py-2 text-[12.5px]">
                <b><bdi>{String(m.row.installation_no ?? "")}</bdi></b>
                <span className="truncate"><bdi>{String(m.row.customer_name ?? m.row.account_no ?? "")}</bdi>
                  {m.state !== "same" && file.status !== "cancelled" && <small className="ms-1.5 rounded-full bg-[#fbf1de] px-1.5 text-[10.5px] font-semibold text-[#8a5f13]">{t(STATE[m.state])}</small>}</span>
                <bdi dir="ltr" className="tabular-nums text-muted">{String(m.row.meter_no ?? "")}</bdi>
              </div>
            ))}
            {canAct && file.status === "waiting" && !cancelling && <p className="mt-3 text-[12px] text-muted">{t("hxCancelNote")}</p>}
          </>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
        {cancelling ? (
          <>
            <textarea value={reason} onChange={(e) => { setReason(e.target.value); setErr(null); }} rows={2} maxLength={300} autoFocus
              aria-label={t("hxCancelReason")} placeholder={t("hxCancelReason")} className="w-full rounded-ctl border border-line bg-paper px-3 py-2 text-[14px] outline-none focus:border-navy-600" />
            {err && <p className="m-0 w-full text-[12.5px] text-bad" role="alert">{err}</p>}
            <button type="button" disabled={busy} onClick={() => void cancel()} className="inline-flex flex-1 items-center justify-center gap-2 rounded-ctl bg-bad px-4 py-2.5 text-sm font-semibold text-white">{t("hxCancelGo")}</button>
            <button type="button" disabled={busy} onClick={() => { setCancelling(false); setErr(null); }} className="rounded-ctl border border-line px-4 py-2.5 text-sm">{t("cancel")}</button>
          </>
        ) : (
          <>
            <button type="button" onClick={onDownload} disabled={file.status === "cancelled"} className="inline-flex flex-1 items-center justify-center gap-2 rounded-ctl bg-gold px-4 py-2.5 text-sm font-semibold text-navy disabled:opacity-50">
              <Icon name="download" className="h-[18px] w-[18px]" />{t("hxDownloadAgain")}
            </button>
            {canAct && file.status === "waiting" && (
              <button type="button" onClick={() => setCancelling(true)} className="inline-flex items-center gap-2 rounded-ctl border-[1.5px] border-[#e9a39b] bg-paper px-4 py-2.5 text-sm font-semibold text-bad">{t("hxCancelFile")}</button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
