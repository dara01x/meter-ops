import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import { fmtDateTime } from "@/lib/dates";
import { cleanReason, removeAccount, restoreAccount, type Account, type Removed } from "@/data/payments";
import { FieldBox, Panel, ghostBtn, inputCls } from "@/pages/users/Panel";
import { EqNum } from "@/pages/review/ReviewBits";

// Client edit 2026-12-26: delete a customer from Payments with a note ("some of them we entered twice"). The customer
// leaves the list and the totals; the meter, its photos and its HEXING file stay. The Deleted tab keeps the note,
// who and when, and brings the customer back.

const WHYS = ["pyDelTwice", "pyDelWrong", "pyDelOther"] as const;

export function RemoveDialog({ a, onClose, onDone }: { a: Account; onClose: () => void; onDone: (m: string) => void }) {
  const { t } = useLanguage();
  const [pick, setPick] = useState<(typeof WHYS)[number] | null>(null);
  const [why, setWhy] = useState(""), [msg, setMsg] = useState<string | null>(null), [busy, setBusy] = useState(false);
  // A quick reason fills the note; the user can add to it. "Other" clears it only when it still holds a quick reason.
  const choose = (k: (typeof WHYS)[number]) => {
    const quick = WHYS.slice(0, 2).map((x) => t(x) as string);
    if (!why.trim() || quick.includes(why.trim())) setWhy(k === "pyDelOther" ? "" : t(k));
    setPick(k); setMsg(null);
  };
  const go = async () => {
    const r = cleanReason(why);
    if (!r) return setMsg(t("pyDelNeed"));
    setBusy(true);
    const ok = await removeAccount(a.id, r);
    setBusy(false);
    if (!ok) return setMsg(t("pyFailed"));
    onDone(t("pyDelDone"));
  };
  return (
    <Panel title={t("pyDelT")} onClose={onClose}
      foot={<><button disabled={busy} onClick={() => void go()} className="inline-flex flex-1 items-center justify-center gap-2 rounded-ctl bg-bad py-3 text-sm font-semibold text-white disabled:opacity-60"><Icon name="trash" className="h-4 w-4" />{t("pyDelGo")}</button><button onClick={onClose} className={ghostBtn}>{t("cancel")}</button></>}>
      <p className="m-0 text-[13px] text-muted"><bdi>{a.customer_name}</bdi> · <bdi>{a.task_id}</bdi> · <bdi dir="ltr">{a.new_serial}</bdi></p>
      <div className="flex flex-col gap-1.5 rounded-xl bg-[#fdf6ea] p-3 text-[13px]">
        {a.paid > 0 && <span className="flex gap-2"><Icon name="alert" className="mt-0.5 h-4 w-4 flex-none text-gold-700" />{t("pyDelPaid").replace("{a}", `${a.paid.toLocaleString("en-US")} ${t("ifIqd")}`)}</span>}
        <span className="flex gap-2"><Icon name="check" className="mt-0.5 h-4 w-4 flex-none text-ok" />{t("pyDelStay")}</span>
      </div>
      <div>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {WHYS.map((k) => <button key={k} type="button" aria-pressed={pick === k} onClick={() => choose(k)}
            className={`min-h-10 rounded-full border px-3.5 text-[13px] font-semibold ${pick === k ? "border-navy bg-navy text-white" : "border-line bg-paper"}`}>{t(k)}</button>)}
        </div>
        <FieldBox label={`${t("pyDelWhy")} *`}><textarea className={`${inputCls} min-h-[88px]`} value={why} maxLength={500} placeholder={t("pyDelHint")} onChange={(e) => { setWhy(e.target.value); setMsg(null); }} /></FieldBox>
      </div>
      {msg && <p className="m-0 rounded-ctl bg-[#fbe9e7] px-3 py-2 text-[12.5px] text-bad" role="alert">{msg}</p>}
    </Panel>
  );
}

export function DeletedList({ rows, failed, onDone }: { rows: Removed[] | null; failed: boolean; onDone: (m: string) => void }) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState<string | null>(null);
  const back = async (r: Removed) => {
    setBusy(r.id);
    const ok = await restoreAccount(r.id);
    setBusy(null);
    onDone(t(ok ? "pyGoneBackDone" : "pyFailed"));
  };
  if (failed && !rows) return <p className="rounded-card border border-[#f0c4b8] bg-[#fbe9e3] p-4 text-sm text-[#a4402c]">{t("rvLoadFailed")}</p>;
  if (!rows) return <p className="p-4 text-sm text-muted">{t("loading")}</p>;
  if (!rows.length) return <p className="rounded-card border border-line bg-paper p-6 text-center text-sm text-muted">{t("pyGoneEmpty")}</p>;
  return (
    <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
      {rows.map((r) => (
        <article key={r.id} className="flex flex-col gap-2 rounded-tile border border-line bg-paper p-3.5 shadow-card">
          <div className="flex items-center justify-between gap-2"><b className="truncate text-[15px]"><bdi>{r.customer_name}</bdi></b><span className="flex-none text-[12px] text-muted"><bdi>{r.task_id}</bdi></span></div>
          <div className="text-[12px] text-muted">{t("pyColMeter")} <EqNum v={r.new_serial} /> · {t("pyPaidW")} <bdi dir="ltr">{r.paid.toLocaleString("en-US")} {t("ifIqd")}</bdi></div>
          <p className="m-0 break-words rounded-xl bg-[#fbe9e7] px-3 py-2 text-[13px]"><b className="text-bad">{t("pyGoneWhy")}</b> <bdi>{r.reason}</bdi></p>
          <div className="text-[12px] text-muted">{t("pyGoneBy")} <bdi>{r.removed_by_name ?? "—"}</bdi> · <bdi>{fmtDateTime(r.removed_at)}</bdi></div>
          <button disabled={busy === r.id} onClick={() => void back(r)} className="mt-auto inline-flex min-h-11 items-center justify-center gap-2 rounded-ctl border border-line bg-paper px-4 py-2 text-[13.5px] font-semibold disabled:opacity-60"><Icon name="undo" className="h-4 w-4" />{t("pyGoneBack")}</button>
        </article>
      ))}
    </div>
  );
}
