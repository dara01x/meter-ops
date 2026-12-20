import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { iraqDay } from "@/lib/dates";
import { cleanPhone, digits, phoneOk, readingOf, sealOk, type MeterType } from "@/data/install";
import { deleteInstallation, editInstallation, markEncroachment, type EditFields, type ReviewRow } from "@/data/review";
import { DeleteWarnings } from "./DeleteWarnings";
import { FieldBox, Panel, ghostBtn, inputCls, primaryBtn } from "@/pages/users/Panel";
import { EqNum } from "./ReviewBits";

// Phase 31: Omed's tools from the mini form, in the full app. Each opens in the side panel (a sheet on the phone).
// The database checks the role and the rules; these screens check what can be checked before sending.

const TYPES: [MeterType, StringKey][] = [["single_phase", "ifSingle"], ["three_phase", "ifThree"], ["ct", "ifCt"]];
const err = (m: string | null) => m && <p className="m-0 rounded-ctl bg-[#fbe9e7] px-3 py-2 text-[12.5px] text-bad" role="alert">{m}</p>;
const radio = (on: boolean) => `flex-1 rounded-[9px] px-1 py-2 text-[12.5px] ${on ? "bg-navy font-semibold text-white" : "text-muted"}`;
const req = <span className="text-bad"> *</span>;

/** Correct a record's typed details. An app record's team, area, feeder and transformer come from its task and stay. */
export function EditRecord({ row, teams, onClose, onSaved }: { row: ReviewRow; teams: string[]; onClose: () => void; onSaved: (msg: string) => void }) {
  const { t } = useLanguage();
  const mini = row.source === "mini";
  const [v, setV] = useState({
    team: row.team, area: row.area, feeder: row.feeder, transformer: row.transformer, technician: row.technician ?? "", customer_account: row.customer_account ?? "",
    customer_name: row.customer_name ?? "", meter_type: row.meter_type, old_serial: row.old_serial ?? "", old_reading: row.old_reading == null ? "" : String(row.old_reading),
    new_serial: row.new_serial, seal_top_no: row.seal_top_no ?? "", seal_bottom_no: row.seal_bottom_no ?? "", notes: row.notes ?? "", phone: row.customer_phone ?? "",
  });
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const up = (p: Partial<typeof v>) => { setV((x) => ({ ...x, ...p })); setMsg(null); };

  const save = async () => {
    const need = (ok: boolean, k: StringKey) => (ok ? null : t("rvReq").replace("{f}", t(k)));
    const miss = (mini ? need(!!v.team.trim(), "rvFldTeam") ?? need(!!v.area.trim(), "rvFldArea") ?? need(!!v.feeder.trim(), "rvFldFeeder") ?? need(!!v.transformer.trim(), "rvFldTransformer") : null)
      ?? (row.is_encroachment ? need(!!v.customer_name.trim(), "rvFldName") : need(!!digits(v.customer_account), "rvFldAccount"))
      ?? need(!!digits(v.new_serial), "ifNewSerial") ?? (row.source === "app" ? need(!!v.technician.trim(), "ifTech") : null);
    if (miss) return setMsg(miss);
    const reading = readingOf(v.old_reading);
    if (Number.isNaN(reading)) return setMsg(t("rvReq").replace("{f}", t("ifOldReading")));
    for (const s of [v.seal_top_no, v.seal_bottom_no]) if (digits(s) && !sealOk(s)) return setMsg(t("ifSealBad"));
    const phone = cleanPhone(v.phone);
    if (row.is_encroachment && phone && !phoneOk(phone)) return setMsg(t("ifNeedPhone"));

    // Only what changed is sent, so the history shows only real changes.
    const next: EditFields = {
      technician: v.technician.trim() || null, customer_account: digits(v.customer_account), customer_name: v.customer_name.trim() || null, meter_type: v.meter_type,
      old_serial: digits(v.old_serial) || null, old_reading: reading, new_serial: digits(v.new_serial), seal_top_no: digits(v.seal_top_no) || null,
      seal_bottom_no: digits(v.seal_bottom_no) || null, notes: v.notes.trim() || null,
      ...(mini ? { team: v.team, area: v.area.trim(), feeder: v.feeder.trim(), transformer: v.transformer.trim() } : {}),
    };
    const changed = Object.fromEntries(Object.entries(next).filter(([k, x]) => x !== ((row as Record<string, unknown>)[k] ?? (typeof x === "string" ? "" : null)))) as EditFields;
    const phoneChanged = row.is_encroachment && (phone || null) !== (row.customer_phone || null);
    if (!Object.keys(changed).length && !phoneChanged) return setMsg(t("rvNoChange"));
    setBusy(true);
    const e = await editInstallation(row.id, changed, phoneChanged ? { value: phone || null } : undefined);
    setBusy(false);
    if (e) return setMsg(t(e === "dupSerial" ? "rvEditDup" : "saveFailed"));
    onSaved(t("rvEditDone").replace("{c}", row.task_id));
  };

  const text = (k: keyof typeof v, label: StringKey, o: { num?: boolean; must?: boolean } = {}) => (
    <FieldBox label={t(label)}>
      <input className={inputCls} value={v[k]} onChange={(e) => up({ [k]: e.target.value })} autoComplete="off" {...(o.num ? { inputMode: "numeric" as const, dir: "ltr" } : {})} aria-required={o.must} />
    </FieldBox>
  );
  return (
    <Panel title={t("rvEditT").replace("{c}", row.task_id)} onClose={onClose}
      foot={<><button disabled={busy} onClick={() => void save()} className={primaryBtn}>{t("rvSave")}</button><button onClick={onClose} className={ghostBtn}>{t("cancel")}</button></>}>
      {row.seal_from_photo && <p className="m-0 rounded-ctl bg-gold-50 px-3 py-2 text-[12.5px] text-gold-700">{t("rvFromPhotoEdit")}</p>}
      {mini ? (
        <>
          <FieldBox label={t("rvFldTeam")}><select className={inputCls} value={v.team} onChange={(e) => up({ team: e.target.value })}>{[...new Set([row.team, ...teams])].map((x) => <option key={x} value={x}>{x}</option>)}</select></FieldBox>
          {text("area", "rvFldArea")}{text("feeder", "rvFldFeeder")}{text("transformer", "rvFldTransformer")}
        </>
      ) : <p className="m-0 text-[12px] text-muted">{t("rvFixedByTask")}</p>}
      {text("technician", "ifTech")}
      {text("customer_account", "rvFldAccount", { num: true })}
      {text("customer_name", "rvFldName")}
      {row.is_encroachment && <div>{text("phone", "rvDPhone", { num: true })}<p className="m-0 mt-1 text-[11.5px] text-muted">{t("ifPhoneH")}</p></div>}
      <div>
        <span className="mb-1 block text-[12.5px] font-semibold text-muted">{t("ifMeterType")}</span>
        <div className="flex gap-1 rounded-ctl bg-paper-2 p-1" role="radiogroup">{TYPES.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={v.meter_type === k} onClick={() => up({ meter_type: k })} className={radio(v.meter_type === k)}>{t(l)}</button>)}</div>
      </div>
      {text("old_serial", "ifOldSerial", { num: true })}{text("old_reading", "ifOldReading", { num: true })}{text("new_serial", "ifNewSerial", { num: true })}
      <div className="grid grid-cols-2 gap-2.5">{text("seal_top_no", "ifSealTopNo", { num: true })}{text("seal_bottom_no", "ifSealBottomNo", { num: true })}</div>
      <FieldBox label={t("ifNotes")}><textarea className={`${inputCls} min-h-[64px]`} value={v.notes} onChange={(e) => up({ notes: e.target.value })} /></FieldBox>
      {err(msg)}
    </Panel>
  );
}

/** An older record becomes an encroachment record: name, phone (optional), plan, first due date, first payment received or not. */
export function MakeEncroachment({ row, onClose, onSaved }: { row: ReviewRow; onClose: () => void; onSaved: (msg: string) => void }) {
  const { t } = useLanguage();
  const today = iraqDay(), day0 = iraqDay(0, new Date(row.submitted_at)), max = iraqDay(62);
  const [name, setName] = useState(row.customer_name ?? "");
  const [phone, setPhone] = useState("");
  const [plan, setPlan] = useState<0 | 1 | 2 | 3>(0);
  const [start, setStart] = useState(today);
  const [got, setGot] = useState(false);
  const [on, setOn] = useState(today);
  const [rc, setRc] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const ph = cleanPhone(phone);
    if (!name.trim()) return setMsg(t("rvReq").replace("{f}", t("rvFldName")));
    if (ph && !phoneOk(ph)) return setMsg(t("ifNeedPhone"));
    if (!plan) return setMsg(t("ifNeedPlan"));
    if (!start || start < day0 || start > max) return setMsg(t("rvBadDue"));
    if (got && (!on || on < day0 || on > today)) return setMsg(t("rvBadPaid"));
    setBusy(true);
    const ok = await markEncroachment(row.id, { name: name.trim(), phone: ph || null, plan, start, paid: got ? { on, receipt: digits(rc) || null } : null });
    setBusy(false);
    if (!ok) return setMsg(t("saveFailed"));
    onSaved(t("rvEncDone").replace("{c}", row.task_id));
  };
  return (
    <Panel title={t("rvMakeEncT").replace("{c}", row.task_id)} onClose={onClose}
      foot={<><button disabled={busy} onClick={() => void save()} className={primaryBtn}>{t("rvSave")}</button><button onClick={onClose} className={ghostBtn}>{t("cancel")}</button></>}>
      <FieldBox label={t("rvFldName")}><input className={inputCls} value={name} onChange={(e) => { setName(e.target.value); setMsg(null); }} autoComplete="off" /></FieldBox>
      <div>
        <FieldBox label={`${t("rvDPhone")} (${t("ifOptional")})`}><input className={inputCls} type="tel" inputMode="numeric" dir="ltr" value={phone} onChange={(e) => { setPhone(e.target.value); setMsg(null); }} placeholder="07XXXXXXXXX" autoComplete="off" /></FieldBox>
        <p className="m-0 mt-1 text-[11.5px] text-muted">{t("ifPhoneH")}</p>
      </div>
      <div>
        <span className="mb-1 block text-[12.5px] font-semibold text-muted">{t("ifPlan")}{req}</span>
        <div className="flex gap-1 rounded-ctl bg-paper-2 p-1" role="radiogroup" aria-label={t("ifPlan")}>
          {([1, 2, 3] as const).map((n) => <button key={n} type="button" role="radio" aria-checked={plan === n} onClick={() => { setPlan(n); setMsg(null); }} className={radio(plan === n)}>{t(`ifP${n}` as StringKey)}</button>)}
        </div>
      </div>
      <div>
        <FieldBox label={t("rvFirstDue")}><input className={inputCls} type="date" dir="ltr" value={start} min={day0} max={max} onChange={(e) => { setStart(e.target.value); setMsg(null); }} /></FieldBox>
        <p className="m-0 mt-1 text-[11.5px] text-muted">{t("rvFirstDueH")}</p>
      </div>
      <label className="flex items-center gap-2.5 text-[13px]"><input type="checkbox" checked={got} onChange={(e) => setGot(e.target.checked)} className="h-[18px] w-[18px] accent-navy" />{t("rvGotBefore")}</label>
      {got && (
        <div className="grid grid-cols-2 gap-2.5">
          <FieldBox label={t("rvPaidOn")}><input className={inputCls} type="date" dir="ltr" value={on} min={day0} max={today} onChange={(e) => { setOn(e.target.value); setMsg(null); }} /></FieldBox>
          <FieldBox label={`${t("ifRcpt")} (${t("ifOptional")})`}><input className={inputCls} inputMode="numeric" dir="ltr" value={rc} onChange={(e) => setRc(e.target.value)} autoComplete="off" /></FieldBox>
        </div>
      )}
      {err(msg)}
    </Panel>
  );
}

/** Erase a record forever, with a reason. What goes with it is shown first as warnings (nothing is blocked, 2026-12-20). */
export function DeleteRecord({ row, onClose, onDeleted }: { row: ReviewRow; onClose: () => void; onDeleted: (msg: string) => void }) {
  const { t } = useLanguage();
  const [why, setWhy] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (why.trim().length < 3) return setMsg(t("rvDelNeedReason"));
    setBusy(true);
    const e = await deleteInstallation(row.id, why.trim());
    setBusy(false);
    if (e) return setMsg(t(e === "hexing" ? "rvDelHexing" : e === "ticket" ? "rvDelTicket" : e === "stock" ? "rvDelStock" : e === "reason" ? "rvDelNeedReason" : "saveFailed"));
    onDeleted(t("rvDelDone").replace("{c}", row.task_id));
  };
  return (
    <Panel title={t("rvDelT").replace("{c}", row.task_id)} onClose={onClose}
      foot={<><button disabled={busy} onClick={() => void go()} className="flex flex-1 items-center justify-center gap-2 rounded-ctl bg-bad py-3 text-sm font-semibold text-white disabled:opacity-60"><Icon name="trash" className="h-4 w-4" />{t("rvDelete")}</button><button onClick={onClose} className={ghostBtn}>{t("cancel")}</button></>}>
      <dl className="m-0 grid grid-cols-2 gap-2.5 text-[13px]">
        <div><dt className="text-[11px] text-muted">{t("ifNewSerial")}</dt><dd className="m-0 font-semibold"><EqNum v={row.new_serial} /></dd></div>
        <div><dt className="text-[11px] text-muted">{t("rvFldAccount")}</dt><dd className="m-0 font-semibold"><EqNum v={row.customer_account} /></dd></div>
      </dl>
      <p className="m-0 flex items-start gap-2 rounded-ctl bg-[#fbe9e7] px-3 py-2.5 text-[13px] text-bad"><Icon name="alert" className="mt-0.5 h-4 w-4 flex-none" />{t("rvDelWarn")}</p>
      {row.is_encroachment && <p className="m-0 flex items-start gap-2 rounded-ctl bg-gold-50 px-3 py-2.5 text-[13px] text-gold-700"><Icon name="alert" className="mt-0.5 h-4 w-4 flex-none" />{t("rvDelEncWarn")}</p>}
      <DeleteWarnings ids={[row.id]} skipPayments />
      <div>
        <FieldBox label={t("rvDelReason")}><textarea className={`${inputCls} min-h-[72px]`} value={why} onChange={(e) => { setWhy(e.target.value); setMsg(null); }} autoFocus /></FieldBox>
        <p className="m-0 mt-1 text-[11.5px] text-muted">{t("rvDelReasonH")}</p>
      </div>
      {err(msg)}
    </Panel>
  );
}
