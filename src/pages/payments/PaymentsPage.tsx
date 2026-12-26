import { useCallback, useEffect, useMemo, useState } from "react";
import { useSavedState } from "@/lib/useSavedState";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { fmtDateTime, iraqDay } from "@/lib/dates";
import { makeXlsx, saveFile } from "@/lib/xlsx";
import { cleanPhone, digits, phoneOk } from "@/data/install";
import { photoUrls } from "@/data/review";
import {
  accountDetail, accountsSheet, cancelPayment, listAccounts, listRemoved, matchAccounts, recordPayment, setPhone, shownAccounts,
  type Account, type Instalment, type PaidPlace, type PayFilters, type PayLog, type PayStatus, type Removed,
} from "@/data/payments";
import { PlaceChoice } from "@/components/PlaceChoice";
import { DeletedList, RemoveDialog } from "./Deleted";
import { FieldBox, Panel, ghostBtn, inputCls, primaryBtn } from "@/pages/users/Panel";
import { Toast } from "@/pages/users/Toast";
import { EqNum } from "@/pages/review/ReviewBits";

// Phase 31: the payments officer's page (the mini form's Payments screen in the full app). Every encroachment
// customer with what is paid, left and late; one opens beside the list (full screen on the phone) to record
// the next instalment, cancel the last one, add the phone, or delete the customer from Payments with a note
// (they move to the Deleted tab and can be brought back). The amounts come from the database.

const dmy = (iso: string | null) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "—");
const money = (n: number, iqd: string) => `${n.toLocaleString("en-US")} ${iqd}`;
const STATUS: Record<PayStatus, [StringKey, string]> = {
  paid: ["pyPaid", "bg-[#e5f3ea] text-ok"], owe: ["pyOwe", "bg-[#e7f0fa] text-[#2563a8]"], late: ["pyLate", "bg-[#fbe9e7] text-bad"],
};
const useWide = () => {
  const [wide, setWide] = useState(() => window.matchMedia("(min-width: 1024px)").matches);
  useEffect(() => { const m = window.matchMedia("(min-width: 1024px)"), f = () => setWide(m.matches); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, []);
  return wide;
};

function Chip({ s }: { s: PayStatus }) {
  const { t } = useLanguage();
  const [k, c] = STATUS[s];
  return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${c}`}>{t(k)}</span>;
}
function Phone({ v }: { v: string | null }) {
  const { t } = useLanguage();
  return v ? <a href={`tel:${v}`} onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 font-semibold text-navy-600"><Icon name="phone" className="h-3.5 w-3.5" /><EqNum v={v} /></a>
    : <span className="whitespace-nowrap rounded-full bg-gold-50 px-2 py-0.5 text-[11.5px] font-semibold text-gold-700">{t("pyNoPhone")}</span>;
}

export function PaymentsPage() {
  const { t } = useLanguage();
  const wide = useWide();
  const [rows, setRows] = useState<Account[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [f, setF] = useSavedState<PayFilters>("payments", { status: "", team: "", plan: "", q: "" });
  const [sel, setSel] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [tab, setTab] = useSavedState<"live" | "gone">("payments-tab", "live");
  const [gone, setGone] = useState<Removed[] | null>(null);
  const [goneFailed, setGoneFailed] = useState(false);
  const load = useCallback(async () => {
    await Promise.all([
      listAccounts().then((r) => { setRows(r); setFailed(false); }).catch(() => setFailed(true)),
      listRemoved().then((r) => { setGone(r); setGoneFailed(false); }).catch(() => setGoneFailed(true)),
    ]);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const base = useMemo(() => matchAccounts(rows ?? [], f), [rows, f]);
  const list = useMemo(() => shownAccounts(base, f.status), [base, f.status]);
  const teams = useMemo(() => [...new Set((rows ?? []).map((r) => r.team).filter(Boolean))].sort(), [rows]);
  const cnt = { "": base.length, owe: base.filter((r) => r.pay_status !== "paid").length, late: base.filter((r) => r.pay_status === "late").length, paid: base.filter((r) => r.pay_status === "paid").length };
  const got = base.reduce((a, r) => a + r.paid, 0), left = base.reduce((a, r) => a + r.left_to_pay, 0);
  const open = (rows ?? []).find((r) => r.id === sel) ?? null;
  const up = <K extends keyof PayFilters>(k: K, v: PayFilters[K]) => setF((x) => ({ ...x, [k]: v }));
  const iqd = t("ifIqd");
  // With a customer open beside the list, the meter and plan columns step aside (both are in the panel).
  const slim = wide && !!open;
  const sel_ = "h-10 rounded-ctl border border-line bg-paper px-3 text-[13.5px] outline-none";

  const kp: [PayFilters["status"], StringKey, string, string][] = [["", "pyAll", "records", "bg-[#e7f0fa] text-[#2563a8]"], ["owe", "pyOwe", "clock", "bg-gold-50 text-gold-700"], ["late", "pyLate", "alert", "bg-[#fbe9e7] text-bad"], ["paid", "pyPaid", "check", "bg-[#e5f3ea] text-ok"]];
  const head = (
    <>
      <div className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-4">
        {kp.map(([s, l, ic, c]) => (
          <button key={s || "all"} onClick={() => up("status", s)} aria-pressed={f.status === s}
            className={`flex items-center gap-2.5 rounded-tile border bg-paper p-2.5 text-start shadow-card ${f.status === s ? "border-navy ring-2 ring-navy/10" : "border-line"}`}>
            <span className={`grid h-9 w-9 flex-none place-items-center rounded-[11px] ${c}`}><Icon name={ic as never} className="h-[18px] w-[18px]" /></span>
            <span><b className="block text-lg leading-tight">{cnt[s]}</b><span className="text-[12px] text-muted">{t(l)}</span></span>
          </button>
        ))}
      </div>
      <div className="mb-3 grid grid-cols-2 gap-2">
        <div className="rounded-tile border border-[#cfe8d8] bg-[#f3faf5] px-3 py-2"><span className="block text-[11.5px] text-muted">{t("pyReceived")}</span><b className="text-[15px]" dir="ltr">{money(got, iqd)}</b></div>
        <div className="rounded-tile border border-line bg-paper px-3 py-2"><span className="block text-[11.5px] text-muted">{t("pyRemain")}</span><b className="text-[15px]" dir="ltr">{money(left, iqd)}</b></div>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex h-10 min-w-[200px] flex-1 items-center gap-2 rounded-ctl border border-line bg-paper focus-within:border-navy-600">
          <span className="ms-3 text-muted"><Icon name="search" className="h-4 w-4" /></span>
          <input type="search" value={f.q} onChange={(e) => up("q", e.target.value)} placeholder={t("pySearch")} aria-label={t("pySearch")} className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none" />
        </div>
        <select value={f.team} onChange={(e) => up("team", e.target.value)} aria-label={t("allTeams")} className={sel_}><option value="">{t("allTeams")}</option>{teams.map((x) => <option key={x} value={x}>{x}</option>)}</select>
        <select value={f.plan} onChange={(e) => up("plan", e.target.value)} aria-label={t("pyAllPlans")} className={sel_}><option value="">{t("pyAllPlans")}</option>{[1, 2, 3].map((p) => <option key={p} value={p}>{t(`ifP${p}` as StringKey)}</option>)}</select>
        <button disabled={!list.length} onClick={() => saveFile(makeXlsx([{ name: "Payments", rows: accountsSheet(list) }]), `encroachment-payments-${iraqDay()}.xlsx`)}
          className="flex h-10 items-center gap-1.5 rounded-ctl border border-line bg-paper px-3 text-[13px] font-semibold disabled:opacity-50"><Icon name="download" className="h-4 w-4" />{t("rvExcel")}</button>
      </div>
      <p className="mb-2 mt-0 text-[12px] text-muted">{t("pyCount").replace("{n}", String(list.length)).replace("{t}", String(rows?.length ?? 0))}</p>
    </>
  );

  const table = (
    <div className="hidden overflow-x-auto rounded-tile border border-line bg-paper md:block">
      <table className="w-full border-collapse text-[13px]">
        <thead><tr className="bg-paper-2 text-xs text-muted">{(["pyColNo", "pyColCust", "pyColPhone", ...(slim ? [] : ["pyColMeter", "pyColPlan"]), "pyColLeft", "pyColNext", "pyColStatus"] as StringKey[]).map((k) => <th key={k} className="whitespace-nowrap px-3 py-2.5 text-start font-semibold">{t(k)}</th>)}</tr></thead>
        <tbody>
          {list.map((r) => (
            <tr key={r.id} onClick={() => setSel(r.id)} tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") setSel(r.id); }} aria-selected={r.id === sel}
              className={`cursor-pointer border-t border-line ${r.id === sel ? "bg-gold-50" : "hover:bg-paper-2"}`}>
              <td className="whitespace-nowrap px-3 py-2.5 font-semibold"><bdi>{r.task_id}</bdi></td>
              <td className="max-w-[200px] truncate px-3 py-2.5"><bdi>{r.customer_name}</bdi></td>
              <td className="whitespace-nowrap px-3 py-2.5"><Phone v={r.customer_phone} /></td>
              {!slim && <td className="whitespace-nowrap px-3 py-2.5"><EqNum v={r.new_serial} /></td>}
              {!slim && <td className="whitespace-nowrap px-3 py-2.5">{t(`ifP${r.payment_plan}` as StringKey)}</td>}
              <td className="whitespace-nowrap px-3 py-2.5">{r.left_to_pay ? <EqNum v={r.left_to_pay.toLocaleString("en-US")} /> : "—"}</td>
              <td className="whitespace-nowrap px-3 py-2.5">{r.next_due ? <bdi dir="ltr">{dmy(r.next_due)}</bdi> : "—"}</td>
              <td className="px-3 py-2.5"><Chip s={r.pay_status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  const cards = (
    <div className="flex flex-col gap-2 md:hidden">
      {list.map((r) => (
        <button key={r.id} onClick={() => setSel(r.id)} className="rounded-tile border border-line bg-paper p-3 text-start shadow-card">
          <span className="flex items-center justify-between gap-2"><b className="truncate text-[15px]"><bdi>{r.customer_name}</bdi></b><Chip s={r.pay_status} /></span>
          <span className="mt-0.5 block text-[12px] text-muted"><bdi>{r.task_id}</bdi> · <EqNum v={r.new_serial} /></span>
          <span className="mt-1 block text-[12.5px]"><Phone v={r.customer_phone} /></span>
          <span className="mt-1 block text-[12px] text-muted">{r.next_due ? <>{t("pyNext")}: <bdi dir="ltr">{dmy(r.next_due)}</bdi> · </> : null}{t("pyColLeft")} <bdi dir="ltr">{money(r.left_to_pay, iqd)}</bdi></span>
        </button>
      ))}
    </div>
  );

  const after = (msg: string) => { setToast(msg); void load(); };
  const tabs = (
    <div className="mb-3 flex gap-1.5" role="tablist">
      {([["live", "pyTabLive", rows?.length], ["gone", "pyTabGone", gone?.length]] as const).map(([k, l, n]) => (
        <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
          className={`min-h-11 flex-1 rounded-ctl border px-4 py-2 text-[13.5px] font-semibold md:min-h-0 md:flex-none ${tab === k ? "border-navy bg-navy text-white" : "border-line bg-paper"}`}>
          {t(l)}{n === undefined ? "" : ` ${n}`}</button>
      ))}
    </div>
  );
  if (tab === "gone") return (
    <div>
      {tabs}
      <DeletedList rows={gone} failed={goneFailed} onDone={after} />
      <Toast text={toast} onDone={() => setToast(null)} />
    </div>
  );
  return (
    <div>
      {tabs}
      {failed && !rows ? <p className="rounded-card border border-[#f0c4b8] bg-[#fbe9e3] p-4 text-sm text-[#a4402c]">{t("rvLoadFailed")}</p>
        : !rows ? <p className="p-4 text-sm text-muted">{t("loading")}</p> : (
          <>
            {head}
            <div className={wide ? "grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_400px]" : ""}>
              <div className="min-w-0">{list.length ? <>{table}{cards}</> : <p className="rounded-card border border-line bg-paper p-6 text-center text-sm text-muted">{t("pyEmpty")}</p>}</div>
              {wide && (open ? <div className="sticky top-0 h-[calc(100vh-190px)] min-h-[480px]"><Detail key={`${open.id}-${open.paid}-${open.customer_phone}`} a={open} onClose={() => setSel(null)} onDone={after} onGone={(m) => { setSel(null); after(m); }} /></div>
                : <div className="grid h-[240px] place-items-center rounded-card border border-dashed border-line text-center text-[13px] text-muted"><span><Icon name="cash" className="mx-auto mb-2 h-7 w-7" />{t("pyPick")}</span></div>)}
            </div>
            {!wide && open && <Detail key={`${open.id}-${open.paid}-${open.customer_phone}`} a={open} onClose={() => setSel(null)} onDone={after} onGone={(m) => { setSel(null); after(m); }} />}
          </>
        )}
      <Toast text={toast} onDone={() => setToast(null)} />
    </div>
  );
}

/** One customer: phone, paid and left, the instalments, the history, the photos; record / cancel / phone. */
function Detail({ a, onClose, onDone, onGone }: { a: Account; onClose: () => void; onDone: (msg: string) => void; onGone: (msg: string) => void }) {
  const { t } = useLanguage();
  const iqd = t("ifIqd");
  const [d, setD] = useState<{ pays: Instalment[]; log: PayLog[]; photos: string[] } | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [dlg, setDlg] = useState<"rec" | "cancel" | "phone" | "gone" | null>(null);
  useEffect(() => { void accountDetail(a.id).then((x) => { setD(x); void photoUrls(x.photos).then(setUrls).catch(() => {}); }).catch(() => setD({ pays: [], log: [], photos: [] })); }, [a.id]);
  const next = d?.pays.find((p) => !p.paid_on) ?? null;
  const last = d ? [...d.pays].reverse().find((p) => p.paid_on) ?? null : null;
  const instOf = (id: string) => d?.pays.find((p) => p.id === id);
  const placeText = (v: PaidPlace) => t(v === "home" ? "pyAtHome" : "pyAtCompany");
  const logNote = (n: string | null) => (n === "At installation" ? t("pyAtInstall") : n === "Added later by the reviewer" ? t("pyAddedLater") : n);

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-paper lg:static lg:z-auto lg:h-full lg:rounded-card lg:border lg:border-line lg:shadow-card" role="dialog" aria-label={a.customer_name}>
      <div className="flex-none border-b border-line px-4 pb-2.5 pt-3" style={{ paddingTop: "max(12px, env(safe-area-inset-top))" }}>
        <div className="flex items-center gap-2">
          <button onClick={onClose} aria-label={t("pyBack")} className="grid h-8 w-8 flex-none place-items-center rounded-full bg-[#e1e7ef]"><Icon name="x" className="h-4 w-4" /></button>
          <b className="min-w-0 flex-1 truncate text-base"><bdi>{a.customer_name}</bdi></b><Chip s={a.pay_status} />
        </div>
        <div className="mt-0.5 text-[12px] text-muted"><bdi>{a.task_id}</bdi> · <bdi>{a.team}</bdi> · {t("pyInstalledOn")} <bdi dir="ltr">{dmy(a.installed_on)}</bdi></div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-4 py-3">
        <dl className="m-0 grid grid-cols-2 gap-x-3 gap-y-2.5 text-[12.5px]">
          <div><dt className="text-[11px] text-muted">{t("pyColPhone")}</dt><dd className="m-0 flex items-center gap-1.5"><Phone v={a.customer_phone} />
            <button onClick={() => setDlg("phone")} aria-label={t("pyEditPhone")} title={t("pyEditPhone")} className="grid h-6 w-6 place-items-center rounded-md border border-line"><Icon name="pencil" className="h-3 w-3" /></button></dd></div>
          <div><dt className="text-[11px] text-muted">{t("pyColMeter")}</dt><dd className="m-0 font-semibold"><EqNum v={a.new_serial} /></dd></div>
          <div><dt className="text-[11px] text-muted">{t("pyPaidW")}</dt><dd className="m-0 font-semibold" dir="ltr">{money(a.paid, iqd)}</dd></div>
          <div><dt className="text-[11px] text-muted">{t("pyColLeft")}</dt><dd className="m-0 font-semibold" dir="ltr">{money(a.left_to_pay, iqd)}</dd></div>
        </dl>
        <div className="mb-1.5 mt-4 text-xs font-bold text-muted">{t(`ifP${a.payment_plan}` as StringKey)}</div>
        {!d ? <p className="text-sm text-muted">{t("loading")}</p> : d.pays.map((p) => {
          const late = !p.paid_on && p.id === next?.id && a.pay_status === "late";
          return (
            <div key={p.id} className={`mb-1.5 flex items-center gap-2.5 rounded-xl border px-2.5 py-2 text-[12.5px] ${p.paid_on ? "border-[#cfe8d8] bg-[#f3faf5]" : late ? "border-[#f0c4b8] bg-[#fbe9e7]" : "border-line bg-paper"}`}>
              <span className={`grid h-6 w-6 flex-none place-items-center rounded-full text-[11px] font-bold ${p.paid_on ? "bg-ok text-white" : "bg-navy text-white"}`}>{p.paid_on ? <Icon name="check" className="h-3 w-3" /> : p.n}</span>
              <span className="min-w-0 flex-1"><b className="block font-semibold">{t("pyInstN").replace("{i}", String(p.n)).replace("{n}", String(p.of_n))}</b>
                <small className="text-[11.5px] text-muted">{p.paid_on ? <>{t("pyPaidOn")} <bdi dir="ltr">{dmy(p.paid_on)}</bdi>{p.receipt_no ? <> · #<bdi>{p.receipt_no}</bdi></> : null}{p.n === 1 && p.paid_place && <> · <b className="font-semibold text-ink">{placeText(p.paid_place)}</b></>}</> : <>{t("pyDue")} <bdi dir="ltr">{dmy(p.due_date)}</bdi></>}
                  {late && <b className="text-bad"> · {t("pyLateD").replace("{n}", String(a.days_overdue))}</b>}</small></span>
              <span className="whitespace-nowrap font-semibold" dir="ltr">{money(p.amount, iqd)}</span>
            </div>
          );
        })}
        {d && d.log.length > 0 && (<>
          <div className="mb-1.5 mt-4 text-xs font-bold text-muted">{t("pyHistory")}</div>
          {d.log.map((l) => <p key={l.id} className="m-0 mb-1 text-[12px] text-muted"><bdi>{fmtDateTime(l.at)}</bdi> · {t(l.action === "paid" ? "pyLogPaid" : "pyLogCancelled")} {instOf(l.payment_id) ? `(${instOf(l.payment_id)!.n})` : ""} <bdi dir="ltr">{money(l.amount, iqd)}</bdi>{l.place && instOf(l.payment_id)?.n === 1 ? <> · {placeText(l.place)}</> : null}{l.note ? <> · {logNote(l.note)}</> : null}{l.by ? <> · {l.by}</> : null}</p>)}
        </>)}
        {Object.keys(urls).length > 0 && (<>
          <div className="mb-1.5 mt-4 text-xs font-bold text-muted">{t("pyPhotos")}</div>
          <div className="grid grid-cols-3 gap-1.5">{d!.photos.filter((p) => urls[p]).map((p) => <a key={p} href={urls[p]} target="_blank" rel="noopener noreferrer" className="block aspect-[4/3] overflow-hidden rounded-[11px] bg-paper-3"><img src={urls[p]} alt="" loading="lazy" className="h-full w-full object-cover" /></a>)}</div>
        </>)}
      </div>
      <div className="flex flex-none flex-wrap gap-2 border-t border-line bg-paper px-4 py-3" style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}>
          {next && <button onClick={() => setDlg("rec")} className="inline-flex flex-1 items-center justify-center gap-2 rounded-ctl bg-ok px-4 py-2.5 text-sm font-semibold text-white"><Icon name="cash" className="h-4 w-4" />{t("pyRecord")} · <bdi dir="ltr">{money(next.amount, iqd)}</bdi></button>}
          {last && <button onClick={() => setDlg("cancel")} className="inline-flex items-center justify-center gap-2 rounded-ctl border-[1.5px] border-line bg-paper px-4 py-2.5 text-sm font-semibold"><Icon name="undo" className="h-4 w-4" />{t("pyCancelP")}</button>}
        <button onClick={() => setDlg("gone")} className="inline-flex w-full items-center justify-center gap-2 rounded-ctl border-[1.5px] border-[#e9a39b] bg-paper px-4 py-2.5 text-sm font-semibold text-bad"><Icon name="trash" className="h-4 w-4" />{t("pyDel")}</button>
      </div>
      {dlg === "rec" && next && <RecordDialog a={a} p={next} onClose={() => setDlg(null)} onDone={(m) => { setDlg(null); onDone(m); }} />}
      {dlg === "cancel" && last && <CancelDialog a={a} p={last} onClose={() => setDlg(null)} onDone={(m) => { setDlg(null); onDone(m); }} />}
      {dlg === "gone" && <RemoveDialog a={a} onClose={() => setDlg(null)} onDone={onGone} />}
      {dlg === "phone" && <PhoneDialog a={a} onClose={() => setDlg(null)} onDone={(m) => { setDlg(null); onDone(m); }} />}
    </div>
  );
}

const err = (m: string | null) => m && <p className="m-0 rounded-ctl bg-[#fbe9e7] px-3 py-2 text-[12.5px] text-bad" role="alert">{m}</p>;

function RecordDialog({ a, p, onClose, onDone }: { a: Account; p: Instalment; onClose: () => void; onDone: (m: string) => void }) {
  const { t } = useLanguage();
  const today = iraqDay();
  const [on, setOn] = useState(today), [rc, setRc] = useState(""), [note, setNote] = useState(""), [place, setPlace] = useState<PaidPlace | "">("");
  const [msg, setMsg] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const save = async () => {
    if (!on || on < a.installed_on || on > today) return setMsg(t("rvBadPaid"));
    if (p.n === 1 && !place) return setMsg(t("pyNeedPlace"));
    setBusy(true);
    const ok = await recordPayment(p.id, on, digits(rc) || null, note.trim() || null, p.n === 1 && place ? place : null);
    setBusy(false);
    if (!ok) return setMsg(t("pyFailed"));
    onDone(t("saved"));
  };
  return (
    <Panel title={t("pyRecordT").replace("{i}", String(p.n)).replace("{n}", String(p.of_n))} onClose={onClose}
      foot={<><button disabled={busy} onClick={() => void save()} className={primaryBtn}>{t("pyRecord")}</button><button onClick={onClose} className={ghostBtn}>{t("cancel")}</button></>}>
      <p className="m-0 text-[13px] text-muted"><bdi>{a.customer_name}</bdi> · <bdi>{a.task_id}</bdi></p>
      <div><FieldBox label={t("pyAmount")}><input className={`${inputCls} bg-paper-2 font-semibold`} value={`${p.amount.toLocaleString("en-US")} ${t("ifIqd")}`} dir="ltr" readOnly /></FieldBox><p className="m-0 mt-1 text-[11.5px] text-muted">{t("pyFixedAmt")}</p></div>
      {p.n === 1 && <PlaceChoice label={t("ifPlaceQ")} value={place} onChange={(v) => { setPlace(v); setMsg(null); }} />}
      <div className="grid grid-cols-2 gap-2.5">
        <FieldBox label={t("pyDateRecv")}><input className={inputCls} type="date" dir="ltr" value={on} min={a.installed_on} max={today} onChange={(e) => { setOn(e.target.value); setMsg(null); }} /></FieldBox>
        <FieldBox label={`${t("ifRcpt")} (${t("ifOptional")})`}><input className={inputCls} inputMode="numeric" dir="ltr" value={rc} onChange={(e) => setRc(e.target.value)} autoComplete="off" /></FieldBox>
      </div>
      <FieldBox label={`${t("pyNote")} (${t("ifOptional")})`}><input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} autoComplete="off" /></FieldBox>
      {err(msg)}
    </Panel>
  );
}

function CancelDialog({ a, p, onClose, onDone }: { a: Account; p: Instalment; onClose: () => void; onDone: (m: string) => void }) {
  const { t } = useLanguage();
  const [why, setWhy] = useState(""), [msg, setMsg] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const go = async () => {
    if (!why.trim()) return setMsg(t("pyNeedReason"));
    setBusy(true);
    const ok = await cancelPayment(p.id, why.trim());
    setBusy(false);
    if (!ok) return setMsg(t("pyFailed"));
    onDone(t("saved"));
  };
  return (
    <Panel title={t("pyCancelP")} onClose={onClose}
      foot={<><button disabled={busy} onClick={() => void go()} className="flex-1 rounded-ctl bg-bad py-3 text-sm font-semibold text-white disabled:opacity-60">{t("pyCancelDo")}</button><button onClick={onClose} className={ghostBtn}>{t("cancel")}</button></>}>
      <p className="m-0 text-[13px] text-muted"><bdi>{a.customer_name}</bdi> · {t("pyInstN").replace("{i}", String(p.n)).replace("{n}", String(p.of_n))} · <bdi dir="ltr">{p.amount.toLocaleString("en-US")} {t("ifIqd")}</bdi></p>
      <FieldBox label={t("pyCancelWhy")}><textarea className={`${inputCls} min-h-[72px]`} value={why} onChange={(e) => { setWhy(e.target.value); setMsg(null); }} autoFocus /></FieldBox>
      {err(msg)}
    </Panel>
  );
}

function PhoneDialog({ a, onClose, onDone }: { a: Account; onClose: () => void; onDone: (m: string) => void }) {
  const { t } = useLanguage();
  const [v, setV] = useState(a.customer_phone ?? ""), [msg, setMsg] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const save = async () => {
    const ph = cleanPhone(v);
    if (ph && !phoneOk(ph)) return setMsg(t("ifNeedPhone"));
    setBusy(true);
    const ok = await setPhone(a.id, ph || null);
    setBusy(false);
    if (!ok) return setMsg(t("saveFailed"));
    onDone(t("saved"));
  };
  return (
    <Panel title={t("pyEditPhone")} onClose={onClose}
      foot={<><button disabled={busy} onClick={() => void save()} className={primaryBtn}>{t("rvSave")}</button><button onClick={onClose} className={ghostBtn}>{t("cancel")}</button></>}>
      <p className="m-0 text-[13px] text-muted"><bdi>{a.customer_name}</bdi> · <bdi>{a.task_id}</bdi></p>
      <div><FieldBox label={t("pyColPhone")}><input className={inputCls} type="tel" inputMode="numeric" dir="ltr" value={v} onChange={(e) => { setV(e.target.value); setMsg(null); }} placeholder="07XXXXXXXXX" autoComplete="off" autoFocus /></FieldBox>
        <p className="m-0 mt-1 text-[11.5px] text-muted">{t("ifPhoneH")}</p></div>
      {err(msg)}
    </Panel>
  );
}
