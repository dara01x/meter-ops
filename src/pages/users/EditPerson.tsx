import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Avatar } from "@/components/layout/Avatar";
import { HUES, ROLE_HUE } from "@/app/hues";
import { ROLE_KEYS, ROLES, roleFromDb, roleToDb, type Role } from "@/app/roles";
import { useLanguage } from "@/i18n/LanguageContext";
import { listChanges, removePhoto, setPassword, setUserPhoto, updateUser, type Change, type DbUser } from "@/data/users";

type Props = {
  user: DbUser; photo: string | null; isMe: boolean; teams: string[]; names: Record<string, string>;
  onClose: () => void; onSaved: (msg: string) => void; onError: (msg: string) => void;
};

// Computer: a panel from the side. Phone: a tall sheet from the bottom with Save/Cancel pinned at its foot.
export function EditPerson({ user, photo, isMe, teams, names, onClose, onSaved, onError }: Props) {
  const { lang, t } = useLanguage();
  const startRole = roleFromDb(user.role) ?? "supervisor";
  const [role, setRole] = useState<Role>(startRole);
  const [team, setTeam] = useState(user.team ?? "");
  const [active, setActive] = useState(user.active);
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [changes, setChanges] = useState<Change[] | null>(null);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => { listChanges(user.id).then(setChanges).catch(() => setChanges([])); }, [user.id]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const roleName = (db: string | null) => { const r = roleFromDb(db); return r ? ROLES[r][lang] : db ?? ""; };
  const line = (c: Change) => {
    if (c.field === "role") return t("hRole").replace("{a}", roleName(c.old_value)).replace("{b}", roleName(c.new_value));
    if (c.field === "team") return t("hTeam").replace("{a}", c.old_value ?? t("noTeam")).replace("{b}", c.new_value ?? t("noTeam"));
    if (c.field === "active") return c.new_value === "true" ? t("hOn") : t("hOff");
    if (c.field === "photo") return c.new_value ? t("hPhotoSet") : t("hPhotoRemoved");
    return t("hPassword");
  };
  // Figures only (04/12/2026 14:56, Iraq time), so the line reads the same in both languages.
  const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Baghdad" }).replace(",", "");

  async function save() {
    const patch: { role?: string; team?: string | null; active?: boolean } = {};
    if (role !== startRole) patch.role = roleToDb(role);
    if ((team || null) !== (user.team ?? null)) patch.team = team || null;
    if (active !== user.active) patch.active = active;
    if (!Object.keys(patch).length) return onClose();
    setBusy(true);
    try { await updateUser(user.id, patch); onSaved(t("saved")); onClose(); } catch { onError(t("saveFailed")); } finally { setBusy(false); }
  }
  async function newPassword() {
    if (pw.length < 8) return onError(t("errPassShort"));
    setBusy(true);
    try { await setPassword(user.id, pw); setPw(""); onSaved(t("passwordSet")); setChanges(await listChanges(user.id)); } catch { onError(t("saveFailed")); } finally { setBusy(false); }
  }
  // The administrator can give anyone a photo (cropped and shrunk first, like on "My account").
  async function pickPhoto(f: File | undefined) {
    if (!f) return;
    setBusy(true);
    try { await setUserPhoto(user.id, f, user.avatar_path); onSaved(t("saved")); setChanges(await listChanges(user.id)); } catch { onError(t("saveFailed")); } finally { setBusy(false); if (file.current) file.current.value = ""; }
  }
  async function dropPhoto() {
    setBusy(true);
    try { await removePhoto(user.id, user.avatar_path); onSaved(t("saved")); } catch { onError(t("saveFailed")); } finally { setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={`${t("edit")}: ${user.full_name}`}>
      <div className="absolute inset-0 bg-navy-900/35" onClick={onClose} />
      <div className="absolute inset-x-0 bottom-0 flex max-h-[92%] flex-col rounded-t-[26px] bg-paper shadow-[0_-10px_30px_rgba(3,20,42,.2)] md:inset-y-0 md:bottom-auto md:start-auto md:end-0 md:h-full md:max-h-none md:w-[420px] md:rounded-none md:shadow-[0_0_40px_-12px_rgba(3,20,42,.45)]">
        <div className="mx-auto mb-1 mt-2 h-1 w-10 flex-none rounded bg-line md:hidden" />
        <div className="relative flex flex-none flex-col items-center gap-2 border-b border-line px-4 pb-3.5 pt-1 text-center md:flex-row md:gap-3 md:px-5 md:py-[18px] md:text-start">
          <Avatar text={user.full_name} url={photo} size={64} />
          <div className="w-full min-w-0 md:flex-1">
            <b className="block truncate text-[17px]">{user.full_name}</b>
            <small className="block truncate text-[12.5px] text-muted" dir="ltr">{user.email}</small>
            <span className="mt-1.5 inline-block rounded-full border border-[#ecd3a5] bg-gold-50 px-2.5 py-0.5 text-xs font-semibold text-gold-700 md:hidden">{t("edit")}</span>
          </div>
          <button onClick={onClose} aria-label={t("cancel")} className="absolute top-0 grid h-[34px] w-[34px] place-items-center rounded-[10px] border border-line bg-paper [inset-inline-end:14px] md:static">
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-[18px] overflow-auto px-4 py-3.5 md:px-5 md:py-4">
          {isMe && <div className="rounded-ctl border border-[#ecd3a5] bg-gold-50 px-3 py-2.5 text-[13px] text-[#7a5512]">{t("selfWarn")}</div>}
          <section>
            <h4 className="mb-2 text-[13.5px] font-bold">{t("colRole")}</h4>
            <div className="grid grid-cols-1 gap-1.5 md:grid-cols-2 md:gap-2">
              {ROLE_KEYS.map((r) => {
                const on = role === r;
                return (
                  <button key={r} type="button" disabled={isMe} onClick={() => setRole(r)} aria-pressed={on}
                    className={`transition-soft flex items-center gap-2 rounded-tile border bg-paper px-3 py-3 text-start text-[14.5px] disabled:cursor-not-allowed disabled:opacity-55 md:rounded-ctl md:px-2.5 md:py-2 md:text-[13.5px] ${on ? "border-navy font-semibold shadow-[0_0_0_3px_rgba(5,30,57,.1)]" : "border-line"}`}>
                    <i className="h-[9px] w-[9px] flex-none rounded-full" style={{ background: HUES[ROLE_HUE[r]].color }} />
                    <span className="flex-1">{ROLES[r][lang]}</span>
                    {on && <span className="text-navy"><Icon name="check" className="h-4 w-4" /></span>}
                  </button>
                );
              })}
            </div>
          </section>
          <section>
            <h4 className="mb-2 text-[13.5px] font-bold">{t("colTeam")}</h4>
            <select value={team} disabled={isMe} onChange={(e) => setTeam(e.target.value)}
              className="w-full rounded-ctl border border-transparent bg-paper-2 px-3 py-3 text-sm disabled:opacity-55 md:border-line md:bg-paper md:py-2.5">
              <option value="">{t("noTeam")}</option>
              {(user.team && !teams.includes(user.team) ? [user.team, ...teams] : teams).map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </section>
          <div className="flex items-center justify-between gap-3 rounded-tile border border-line px-3.5 py-3">
            <div><b className="block text-sm">{t("accountActive")}</b><span className="text-[12.5px] text-muted">{active ? t("canSignIn") : t("offExplain")}</span></div>
            <button type="button" role="switch" aria-checked={active} disabled={isMe} onClick={() => setActive((a) => !a)} aria-label={t("accountActive")}
              className={`relative h-[26px] w-[46px] flex-none rounded-full transition-soft disabled:opacity-55 ${active ? "bg-[#2c8650]" : "bg-line"}`}>
              <span className={`absolute top-[3px] h-5 w-5 rounded-full bg-white shadow transition-all ${active ? "[inset-inline-start:23px]" : "[inset-inline-start:3px]"}`} />
            </button>
          </div>
          <section>
            <h4 className="mb-2 text-[13.5px] font-bold">{t("newPassword")}</h4>
            <div className="flex flex-col gap-2 md:flex-row">
              <div className="flex min-w-0 flex-1 items-center rounded-ctl border border-transparent bg-paper-2 focus-within:border-navy-600 md:border-line md:bg-paper">
                <span className="ms-3 text-muted"><Icon name="lock" className="h-[17px] w-[17px]" /></span>
                <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" dir="ltr" placeholder="••••••••"
                  className="min-w-0 flex-1 bg-transparent px-3 py-[11px] text-sm outline-none focus:outline-none focus-visible:outline-none" />
              </div>
              <button type="button" onClick={newPassword} disabled={busy || !pw}
                className="transition-soft inline-flex flex-none items-center justify-center gap-2 whitespace-nowrap rounded-ctl border border-line bg-paper px-4 py-3 text-sm font-semibold disabled:opacity-50 md:py-2.5">
                <Icon name="key" className="h-[17px] w-[17px]" />{t("setBtn")}
              </button>
            </div>
            <p className="mt-1.5 text-[12.5px] text-muted">{t("newPasswordHint")}</p>
          </section>
          <div className="flex flex-wrap gap-2">
            <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => void pickPhoto(e.target.files?.[0])} />
            <button type="button" onClick={() => file.current?.click()} disabled={busy}
              className="inline-flex items-center gap-2 rounded-[10px] border border-line bg-paper px-3 py-2 text-[12.5px] font-semibold disabled:opacity-50">
              <Icon name="camera" className="h-[15px] w-[15px]" />{photo ? t("changePhoto") : t("addPhoto")}
            </button>
            {photo && (
              <button type="button" onClick={dropPhoto} disabled={busy}
                className="inline-flex items-center gap-2 rounded-[10px] border border-[#f0c4b8] bg-[#fbe9e3] px-3 py-2 text-[12.5px] font-semibold text-[#a4402c] disabled:opacity-50">
                <Icon name="trash" className="h-[15px] w-[15px]" />{t("removePhoto")}
              </button>
            )}
          </div>
          <section>
            <h4 className="mb-2 text-[13.5px] font-bold">{t("history")}</h4>
            {changes === null ? <p className="text-[13px] text-muted">{t("loading")}</p> : changes.length === 0 ? <p className="text-[13px] text-muted">{t("noHistory")}</p> : (
              <ol className="m-0 flex list-none flex-col gap-2 p-0">
                {changes.map((c) => (
                  <li key={c.id} className="rounded-ctl bg-paper-2 px-3 py-2.5 text-[12.5px]">
                    <b className="font-semibold">{line(c)}</b>
                    <span className="block text-[11.5px] text-muted">{c.changed_by && <>{t("by")} <bdi>{names[c.changed_by] ?? "—"}</bdi> · </>}<bdi dir="ltr">{when(c.created_at)}</bdi></span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <div className="flex flex-none gap-2.5 border-t border-line bg-paper px-4 pb-4 pt-3 shadow-[0_-8px_18px_-14px_rgba(3,20,42,.4)] md:px-5 md:pb-3.5">
          <button onClick={save} disabled={busy} className="transition-soft flex-1 rounded-ctl bg-navy py-3 text-sm font-semibold text-white hover:bg-navy-700 disabled:opacity-60">{t("saveChanges")}</button>
          <button onClick={onClose} className="flex-1 rounded-ctl border border-line bg-paper py-3 text-sm font-semibold">{t("cancel")}</button>
        </div>
      </div>
    </div>
  );
}
