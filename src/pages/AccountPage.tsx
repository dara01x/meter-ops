import { useRef, useState, type FormEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { Avatar } from "@/components/layout/Avatar";
import { usePerson, useSession } from "@/app/session";
import { useLanguage } from "@/i18n/LanguageContext";
import { changeMyPassword, removePhoto, setMyPhoto } from "@/data/users";
import { RoleChip } from "./users/RoleChip";
import { Toast } from "./users/Toast";

// Every role's own account: photo, details (changed by the administrator), and a new password.
export function AccountPage() {
  const { lang, t } = useLanguage();
  const me = usePerson();
  const { refresh } = useSession();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const joined = new Date(me.joined).toLocaleDateString(lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Baghdad" });

  async function pick(f: File | undefined) {
    if (!f) return;
    setBusy(true);
    try { await setMyPhoto(me.id, f, me.avatarPath); await refresh(); setToast(t("saved")); }
    catch { setToast(t("photoFailed")); }
    finally { setBusy(false); if (file.current) file.current.value = ""; }
  }
  async function drop() {
    setBusy(true);
    try { await removePhoto(me.id, me.avatarPath); await refresh(); setToast(t("saved")); }
    catch { setToast(t("saveFailed")); } finally { setBusy(false); }
  }
  async function savePw(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    if (pw.length < 8) return setErr(t("errPassShort"));
    if (pw !== pw2) return setErr(t("passwordsDiffer"));
    setBusy(true);
    try { await changeMyPassword(pw); setPw(""); setPw2(""); setToast(t("passwordChanged")); }
    catch { setErr(t("saveFailed")); } finally { setBusy(false); }
  }

  const box = "flex items-center rounded-ctl border border-transparent bg-paper-2 focus-within:border-navy-600 md:border-line md:bg-paper";
  const inp = "min-w-0 flex-1 bg-transparent px-3 py-3 text-sm outline-none focus:outline-none focus-visible:outline-none md:py-2.5";

  return (
    <div className="mx-auto grid max-w-[860px] grid-cols-1 gap-3.5 md:grid-cols-[280px_1fr] md:gap-5">
      {/* Photo and who you are */}
      <section className="flex flex-col items-center gap-2 rounded-card border border-line bg-paper p-5 text-center shadow-card">
        <div className="relative">
          <Avatar text={me.name} url={me.avatarUrl} size={104} />
          <button type="button" onClick={() => file.current?.click()} disabled={busy} aria-label={me.avatarUrl ? t("changePhoto") : t("addPhoto")}
            className="absolute bottom-0 grid h-9 w-9 place-items-center rounded-full border-[3px] border-paper bg-navy text-white [inset-inline-end:0]">
            <Icon name="camera" className="h-4 w-4" />
          </button>
        </div>
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
        <b className="mt-1 text-[18px]">{me.name}</b>
        <RoleChip role={me.role} />
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={() => file.current?.click()} disabled={busy}
            className="transition-soft rounded-[10px] border border-line bg-paper px-3 py-1.5 text-[12.5px] font-semibold disabled:opacity-50">
            {me.avatarUrl ? t("changePhoto") : t("addPhoto")}
          </button>
          {me.avatarUrl && (
            <button type="button" onClick={drop} disabled={busy}
              className="rounded-[10px] border border-[#f0c4b8] bg-[#fbe9e3] px-3 py-1.5 text-[12.5px] font-semibold text-[#a4402c] disabled:opacity-50">
              {t("removePhoto")}
            </button>
          )}
        </div>
        <p className="m-0 text-[12px] text-muted">{t("photoHint")}</p>
      </section>

      <div className="flex flex-col gap-3.5 md:gap-5">
        {/* Details */}
        <section className="overflow-hidden rounded-card border border-line bg-paper shadow-card">
          <dl className="m-0 grid grid-cols-2">
            <div className="col-span-2 border-b border-line px-4 py-3">
              <dt className="text-[12px] text-muted">{t("accountEmail")}</dt>
              <dd className="m-0 truncate text-[14.5px] font-semibold" dir="ltr">{me.email}</dd>
            </div>
            <div className="border-line px-4 py-3 [border-inline-end-width:1px]">
              <dt className="text-[12px] text-muted">{t("colTeam")}</dt>
              <dd className="m-0 text-[14.5px] font-semibold">{me.team ?? t("noTeam")}</dd>
            </div>
            <div className="px-4 py-3">
              <dt className="text-[12px] text-muted">{t("joined")}</dt>
              <dd className="m-0 text-[14.5px] font-semibold">{joined}</dd>
            </div>
          </dl>
          <p className="m-0 flex items-center gap-2 border-t border-line bg-paper-2 px-4 py-2.5 text-[12.5px] text-muted">
            <Icon name="lock" className="h-[15px] w-[15px] flex-none" />{t("nameNote")}
          </p>
        </section>

        {/* New password */}
        <form onSubmit={savePw} className="flex flex-col gap-2.5 rounded-card border border-line bg-paper p-4 shadow-card">
          <h3 className="m-0 flex items-center gap-2 text-[15px] font-bold"><Icon name="key" className="h-[18px] w-[18px] text-gold-700" />{t("changePassword")}</h3>
          <label className="text-[12.5px] font-semibold" htmlFor="pw1">{t("newPassword")}</label>
          <div className={box}>
            <span className="ms-3 text-muted"><Icon name="lock" className="h-[17px] w-[17px]" /></span>
            <input id="pw1" type="password" dir="ltr" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} className={inp} />
          </div>
          <label className="text-[12.5px] font-semibold" htmlFor="pw2">{t("newPassword2")}</label>
          <div className={box}>
            <span className="ms-3 text-muted"><Icon name="lock" className="h-[17px] w-[17px]" /></span>
            <input id="pw2" type="password" dir="ltr" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} className={inp} />
          </div>
          {err && <p role="alert" className="m-0 rounded-ctl border border-[#f0c4b8] bg-[#fbe9e3] px-3 py-2 text-[13px] text-[#a4402c]">{err}</p>}
          <button type="submit" disabled={busy || !pw} className="transition-soft mt-1 w-full rounded-ctl bg-navy py-3 text-sm font-semibold text-white hover:bg-navy-700 disabled:opacity-55 md:w-auto md:self-start md:px-6">
            {t("savePassword")}
          </button>
        </form>
      </div>
      <Toast text={toast} onDone={() => setToast(null)} />
    </div>
  );
}
