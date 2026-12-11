import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { flush, removeItem, type OutItem } from "@/data/outbox";

// The outbox (phase 16): everything that waits on the phone, in order, each with its state. Sent by itself;
// a record the database refused stays here with the reason until it is fixed.

const WORK_REASON: Record<string, StringKey> = {
  notYours: "wkNotYours", notStartable: "wkNotStartable", notToday: "wkNotToday", otherOpen: "wkOtherOpen",
};

export function OutboxSheet({ userId, items, sending, onFix, onClose }: {
  userId: string; items: OutItem[]; sending: boolean; onFix: (i: OutItem) => void; onClose: () => void;
}) {
  const { t } = useLanguage();
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); window.removeEventListener("keydown", key); };
  }, [onClose]);

  const title = (i: OutItem) =>
    i.kind === "start" ? t("obStart").replace("{c}", i.taskCode)
    : i.kind === "stop" ? t(i.stop?.stopKind === "finish" ? "obFinish" : "obBreak").replace("{c}", i.taskCode)
    : i.kind === "fix" ? t("obFixItem").replace("{c}", i.fixed?.code ?? "")
    : (i.meter?.customerLabel || i.meter?.account || "—");
  const sub = (i: OutItem) => {
    const time = new Date(i.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Baghdad" });
    if (i.kind === "fix" && i.fixed) return `${i.fixed.label} · ${t("obPhotos").replace("{n}", String(Object.keys(i.fixed.photos).length)).replace("{mb}", (i.fixed.bytes / 1048576).toFixed(1))} · ${time}`;
    if (i.kind !== "meter" || !i.meter) return time;
    const n = Object.keys(i.meter.photos).length;
    return `${i.meter.newSerial} · ${t("obPhotos").replace("{n}", String(n)).replace("{mb}", (i.meter.bytes / 1048576).toFixed(1))} · ${time}`;
  };
  const why = (i: OutItem): string =>
    i.reasonKind === "duplicate" ? t("obDup") : i.reasonKind === "gone" ? t("obGone")
    : i.reasonKind === "work" ? t(WORK_REASON[i.reason ?? ""] ?? "wkErr") : t("ifRefused").replace("{m}", i.reason ?? "");
  const waiting = items.filter((i) => i.state === "wait").length;
  const firstWaiting = items.find((i) => i.state === "wait")?.id;

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={t("obTitle")}>
      <div className="absolute inset-0 hidden bg-navy-900/35 md:block" onClick={onClose} />
      <div className="absolute inset-0 flex flex-col bg-paper-2 md:inset-y-0 md:start-auto md:end-0 md:w-[480px]">
        <div className="flex flex-none items-center gap-2.5 border-b border-line bg-paper p-3.5" style={{ paddingTop: "max(14px, env(safe-area-inset-top))" }}>
          <button onClick={onClose} aria-label={t("obClose")} className="grid h-[34px] w-[34px] flex-none place-items-center rounded-full bg-paper-3"><Icon name="x" className="h-4 w-4" /></button>
          <span className="min-w-0 flex-1"><b className="block truncate text-base">{t("obTitle")}</b><span className="text-[12.5px] text-muted">{t("obSub")}</span></span>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-auto p-3 [&>*]:shrink-0">
          {!online && <p className="m-0 flex items-center gap-2 rounded-tile bg-[#3a2a0e] px-3 py-2.5 text-[12.5px] text-[#f6e2bb]"><Icon name="wifiOff" className="h-[18px] w-[18px] flex-none" />{t("obNoNet")}</p>}
          {items.length === 0 && <p className="m-0 rounded-tile border border-line bg-paper px-4 py-8 text-center text-[13.5px] text-muted">{t("obEmpty")}</p>}
          {items.map((i) => {
            const bad = i.state === "bad", now = sending && i.id === firstWaiting;
            return (
              <div key={i.id} className={`rounded-[16px] border bg-paper p-3 ${bad ? "border-bad/40" : "border-line"}`}>
                <div className="flex items-center gap-2.5">
                  <span className={`grid h-9 w-9 flex-none place-items-center rounded-[11px] ${bad ? "bg-bad/10 text-bad" : i.kind === "meter" || i.kind === "fix" ? "bg-[#fbf1de] text-[#8a5f13]" : "bg-[#e7f0fa] text-[#2563a8]"}`}>
                    <Icon name={i.kind === "meter" ? "meters" : i.kind === "fix" ? "pencil" : i.kind === "start" ? "play" : i.stop?.stopKind === "finish" ? "flag" : "pause"} className="h-[18px] w-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1"><b className="block truncate text-[13.5px]"><bdi>{title(i)}</bdi></b><small className="block truncate text-[11.5px] text-muted"><bdi dir="ltr">{sub(i)}</bdi></small></span>
                  <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${bad ? "bg-bad/10 text-bad" : now ? "bg-[#e7f0fa] text-[#2563a8]" : "bg-gold-100 text-gold-700"}`}>{t(bad ? "obStBad" : now ? "obStSending" : "obStWait")}</span>
                </div>
                {bad && (
                  <>
                    <p className="mb-0 mt-2 text-[12.5px] text-bad">{why(i)}</p>
                    <div className="mt-2 flex gap-2">
                      {i.kind === "meter" && <button onClick={() => onFix(i)} className="flex-1 rounded-ctl bg-gold py-2.5 text-[13px] font-semibold text-navy">{t("obFix")}</button>}
                      <button onClick={() => { if (window.confirm(t("obRemoveAsk"))) void removeItem(i.id); }} className="flex-1 rounded-ctl border border-line py-2.5 text-[13px] font-semibold text-muted">{t("obRemove")}</button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
        {waiting > 0 && (
          <div className="flex-none border-t border-line bg-paper px-3.5 pb-4 pt-3" style={{ paddingBottom: "max(16px, env(safe-area-inset-bottom))" }}>
            <button onClick={() => void flush(userId)} disabled={!online || sending} className="flex w-full items-center justify-center gap-2 rounded-ctl bg-navy py-3.5 text-[15px] font-semibold text-white disabled:opacity-60">
              <Icon name="send" className="h-[18px] w-[18px] text-gold" />{sending ? t("obStSending") : t("obSendNow")}
            </button>
            <p className="mb-0 mt-2 text-center text-[12px] text-muted">{t("obRetry")}</p>
          </div>
        )}
      </div>
    </div>
  );
}
