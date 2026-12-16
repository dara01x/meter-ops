import { useState } from "react";
import { DB_ROLES } from "@/app/roles";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { createUser, type AddError } from "@/data/users";
import { FieldBox, Panel, ghostBtn, inputCls, primaryBtn } from "./Panel";

const ERR: Record<AddError, StringKey> = {
  emailUsed: "errEmailTaken", badEmail: "errEmailBad", badName: "errName", badTeam: "errTeamGone", passShort: "errPassShort", unknown: "saveFailed",
};
// Arabic and Persian digits typed on a phone become 0-9 before saving.
const latin = (s: string) => s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));

// The administrator adds a person: name, email, role, team and the password they will sign in with.
export function AddPerson({ teams, onClose, onAdded }: { teams: string[]; onClose: () => void; onAdded: () => void }) {
  const { lang, t } = useLanguage();
  const [f, setF] = useState({ name: "", email: "", role: "supervisor", team: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<StringKey | null>(null);
  const [done, setDone] = useState<{ name: string; email: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => { setF((x) => ({ ...x, [k]: v })); setErr(null); };

  async function add() {
    const email = latin(f.email).trim().toLowerCase();
    const password = latin(f.password);
    if (f.name.trim().length < 2) return setErr("errName");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return setErr("errEmailBad");
    if (password.length < 8) return setErr("errPassShort");
    setBusy(true);
    const res = await createUser({ email, name: f.name.trim(), role: f.role, team: f.team || null, password });
    setBusy(false);
    if ("error" in res) return setErr(ERR[res.error]);
    setDone({ name: f.name.trim(), email, password });
    onAdded();
  }
  async function copy() {
    if (!done) return;
    const text = `${t("email")}: ${done.email}\n${t("password")}: ${done.password}\n${t("appLink")}: ${window.location.origin}`;
    try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setCopied(false); }
  }

  if (done) {
    return (
      <Panel title={t("addedTitle").replace("{n}", done.name)} onClose={onClose}
        foot={<button onClick={onClose} className={primaryBtn}>{t("close")}</button>}>
        <FieldBox label={t("email")}><div className={`${inputCls} bg-paper-2`} dir="ltr">{done.email}</div></FieldBox>
        <FieldBox label={t("password")}><div className={`${inputCls} bg-paper-2`} dir="ltr">{done.password}</div></FieldBox>
        <button onClick={copy} className="transition-soft rounded-ctl border border-line bg-paper py-2.5 text-sm font-semibold hover:border-navy-600">
          {copied ? t("copied") : t("copyDetails")}
        </button>
        <p className="m-0 text-[12.5px] text-muted">{t("giveToPerson")}</p>
      </Panel>
    );
  }

  return (
    <Panel title={t("addUser")} onClose={onClose}
      foot={<>
        <button onClick={add} disabled={busy} className={primaryBtn}>{busy ? t("adding") : t("addBtn")}</button>
        <button onClick={onClose} className={ghostBtn}>{t("cancel")}</button>
      </>}>
      <FieldBox label={`${t("fullName")} *`}>
        <input value={f.name} onChange={(e) => set("name")(e.target.value)} maxLength={120} className={inputCls} autoComplete="off" />
      </FieldBox>
      <FieldBox label={`${t("email")} *`}>
        <input value={f.email} onChange={(e) => set("email")(e.target.value)} type="email" dir="ltr" className={inputCls} autoComplete="off" placeholder="name@example.com" />
      </FieldBox>
      <FieldBox label={`${t("colRole")} *`}>
        <select value={f.role} onChange={(e) => set("role")(e.target.value)} className={inputCls}>
          {DB_ROLES.map((r) => <option key={r.db} value={r.db}>{r[lang]}</option>)}
        </select>
      </FieldBox>
      <FieldBox label={t("colTeam")}>
        <select value={f.team} onChange={(e) => set("team")(e.target.value)} className={inputCls}>
          <option value="">{t("noTeam")}</option>
          {teams.map((x) => <option key={x} value={x}>{x}</option>)}
        </select>
      </FieldBox>
      <FieldBox label={`${t("password")} *`}>
        <input value={f.password} onChange={(e) => set("password")(e.target.value)} dir="ltr" className={inputCls} autoComplete="new-password" />
      </FieldBox>
      <p className="m-0 -mt-2 text-[12.5px] text-muted">{t("passwordUser")}</p>
      {err && <p role="alert" className="m-0 rounded-ctl border border-[#f0c4b8] bg-[#fbe9e3] px-3 py-2.5 text-[13px] text-[#a4402c]">{t(err)}</p>}
    </Panel>
  );
}
