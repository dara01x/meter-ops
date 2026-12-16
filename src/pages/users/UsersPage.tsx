import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Avatar } from "@/components/layout/Avatar";
import { ROLE_KEYS, ROLES, dbRoleName, roleFromDb, type Role } from "@/app/roles";
import { usePerson } from "@/app/session";
import { useLanguage } from "@/i18n/LanguageContext";
import { listTeamNames, listUsers, photoUrls, type DbUser } from "@/data/users";
import { AddPerson } from "./AddPerson";
import { EditPerson } from "./EditPerson";
import { TeamsTab } from "./TeamsTab";
import { RoleChip, StatusPill } from "./RoleChip";
import { Toast } from "./Toast";

const fold = (s: string) => s.toLowerCase().replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ").trim();

// The administrator's list of every account (search, filters, an edit panel per person, Add user) and the Teams tab.
export function UsersPage() {
  const { lang, t } = useLanguage();
  const me = usePerson();
  const [users, setUsers] = useState<DbUser[] | null>(null);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [teams, setTeams] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState("");
  const [role, setRole] = useState<Role | "">("");
  const [team, setTeam] = useState("");
  const [status, setStatus] = useState<"" | "on" | "off">("");
  const [open, setOpen] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [tab, setTab] = useState<"people" | "teams">("people");
  const [adding, setAdding] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const load = useCallback(async () => {
    try {
      const list = await listUsers();
      setUsers(list);
      setPhotos(await photoUrls(list.map((u) => u.avatar_path ?? "")));
      setFailed(false);
    } catch { setFailed(true); }
  }, []);
  useEffect(() => { void load(); listTeamNames().then(setTeams).catch(() => {}); }, [load, reloadKey]);

  const names = useMemo(() => Object.fromEntries((users ?? []).map((u) => [u.id, u.full_name])), [users]);
  const shown = useMemo(() => {
    const words = fold(q).split(" ").filter(Boolean);
    return (users ?? []).filter((u) => {
      if (role && roleFromDb(u.role) !== role) return false;
      if (team && u.team !== team) return false;
      if (status === "on" && !u.active) return false;
      if (status === "off" && u.active) return false;
      const hay = fold(`${u.full_name} ${u.email ?? ""}`);
      return words.every((w) => hay.includes(w));
    });
  }, [users, q, role, team, status]);

  const editing = users?.find((u) => u.id === open) ?? null;
  const photoOf = (u: DbUser) => (u.avatar_path ? photos[u.avatar_path] ?? null : null);
  const sel = "rounded-ctl border border-line bg-paper px-3 py-2.5 text-[13.5px] md:py-2";

  const tabBtn = (k: "people" | "teams", label: string) => (
    <button role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
      className={`transition-soft rounded-[10px] px-4 py-1.5 text-[13.5px] font-semibold ${tab === k ? "bg-navy text-white" : "text-muted hover:text-ink"}`}>{label}</button>
  );

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div role="tablist" className="inline-flex gap-1 rounded-ctl border border-line bg-paper p-1">
          {tabBtn("people", t("tabPeople"))}{tabBtn("teams", t("tabTeams"))}
        </div>
        {tab === "people" && (
          <button onClick={() => setAdding(true)}
            className="transition-soft inline-flex items-center gap-1.5 rounded-ctl bg-gold px-3.5 py-2 text-[13.5px] font-semibold text-navy hover:brightness-95">
            <Icon name="plus" className="h-4 w-4" />{t("addUser")}
          </button>
        )}
      </div>
      {tab === "teams" ? (
        users ? <TeamsTab users={users} meId={me.id} reloadKey={reloadKey} onError={(m) => setToast(m)}
          onChanged={(m) => { setToast(m); setReloadKey((k) => k + 1); }} /> : <p className="p-4 text-sm text-muted">{t("loading")}</p>
      ) : (<>
      <div className="mb-3 flex flex-col gap-2.5 md:mb-4 md:flex-row md:items-center">
        <div className="flex flex-1 items-center gap-2 rounded-ctl border border-line bg-paper focus-within:border-navy-600">
          <span className="ms-3 text-muted"><Icon name="search" className="h-[17px] w-[17px]" /></span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("searchUsers")} aria-label={t("searchUsers")}
            className="min-w-0 flex-1 bg-transparent py-2.5 text-sm outline-none focus:outline-none focus-visible:outline-none" />
          <span className="me-2 whitespace-nowrap rounded-full bg-paper-2 px-2.5 py-1 text-xs font-semibold text-muted">
            {users ? `${shown.length} / ${users.length}` : "…"} {t("usersN")}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2 md:flex">
          <select value={role} onChange={(e) => setRole(e.target.value as Role | "")} aria-label={t("allRoles")} className={sel}>
            <option value="">{t("allRoles")}</option>
            {ROLE_KEYS.map((r) => <option key={r} value={r}>{ROLES[r][lang]}</option>)}
          </select>
          <select value={team} onChange={(e) => setTeam(e.target.value)} aria-label={t("allTeams")} className={sel}>
            <option value="">{t("allTeams")}</option>
            {teams.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value as "" | "on" | "off")} aria-label={t("anyStatus")} className={sel}>
            <option value="">{t("anyStatus")}</option>
            <option value="on">{t("active")}</option>
            <option value="off">{t("switchedOff")}</option>
          </select>
        </div>
      </div>

      {failed ? (
        <p className="rounded-card border border-[#f0c4b8] bg-[#fbe9e3] p-4 text-sm text-[#a4402c]">{t("saveFailed")}</p>
      ) : !users ? (
        <p className="p-4 text-sm text-muted">{t("loading")}</p>
      ) : shown.length === 0 ? (
        <p className="rounded-card border border-line bg-paper p-6 text-center text-sm text-muted">{t("noResults")}</p>
      ) : (
        <>
          {/* Computer: a table */}
          <div className="hidden overflow-hidden rounded-card border border-line bg-paper shadow-card md:block">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-paper-2 text-start text-[12.5px] text-muted">
                  <th className="px-4 py-2.5 text-start font-semibold">{t("colPerson")}</th>
                  <th className="px-3 py-2.5 text-start font-semibold">{t("colRole")}</th>
                  <th className="px-3 py-2.5 text-start font-semibold">{t("colTeam")}</th>
                  <th className="px-3 py-2.5 text-start font-semibold">{t("colStatus")}</th>
                  <th className="w-[90px]" />
                </tr>
              </thead>
              <tbody>
                {shown.map((u) => {
                  const r = roleFromDb(u.role);
                  return (
                    <tr key={u.id} className={`border-t border-line ${u.active ? "" : "opacity-70"}`}>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-3">
                          <Avatar text={u.full_name} url={photoOf(u)} size={36} />
                          <div className="min-w-0">
                            <b className="block truncate font-semibold">{u.full_name}{u.id === me.id && <span className="ms-1.5 text-xs font-normal text-muted">{t("you")}</span>}</b>
                            <small className="block truncate text-[12px] text-muted" dir="ltr">{u.email}</small>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5">{r ? <RoleChip role={r} /> : <span className="text-[13px] text-muted">{dbRoleName(u.role, lang)}</span>}</td>
                      <td className="px-3 py-2.5 text-[13.5px]">{u.team ?? <span className="text-muted">{t("noTeam")}</span>}</td>
                      <td className="px-3 py-2.5"><StatusPill active={u.active} /></td>
                      <td className="px-3 py-2.5 text-end">
                        <button onClick={() => setOpen(u.id)} aria-label={`${t("edit")}: ${u.full_name}`}
                          className="transition-soft inline-flex items-center gap-1.5 rounded-[10px] border border-line bg-paper px-3 py-1.5 text-[12.5px] font-semibold hover:border-navy-600">
                          <Icon name="pencil" className="h-[14px] w-[14px]" />{t("edit")}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Phone: a card per person */}
          <ul className="m-0 flex list-none flex-col gap-2 p-0 md:hidden">
            {shown.map((u) => {
              const r = roleFromDb(u.role);
              return (
                <li key={u.id}>
                  <button onClick={() => setOpen(u.id)} aria-label={`${t("edit")}: ${u.full_name}`}
                    className={`flex w-full items-center gap-3 rounded-card border border-line bg-paper p-3 text-start shadow-card ${u.active ? "" : "opacity-75"}`}>
                    <Avatar text={u.full_name} url={photoOf(u)} size={44} />
                    <div className="min-w-0 flex-1">
                      <b className="block truncate text-[15px] font-semibold">{u.full_name}{u.id === me.id && <span className="ms-1.5 text-xs font-normal text-muted">{t("you")}</span>}</b>
                      <small className="block truncate text-[12px] text-muted" dir="ltr">{u.email}</small>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {r ? <RoleChip role={r} /> : <span className="text-[12px] text-muted">{dbRoleName(u.role, lang)}</span>}
                        <StatusPill active={u.active} />
                        {u.team && <span className="text-[12px] text-muted">{u.team}</span>}
                      </div>
                    </div>
                    <span className="text-muted"><Icon name="arrow" className="h-[17px] w-[17px] rtl:-scale-x-100" /></span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      </>)}

      {adding && <AddPerson teams={teams} onClose={() => setAdding(false)} onAdded={() => void load()} />}
      {editing && (
        <EditPerson key={editing.id} user={editing} photo={photoOf(editing)} isMe={editing.id === me.id} teams={teams} names={names}
          onClose={() => setOpen(null)}
          onSaved={(m) => { setToast(m); void load(); }}
          onError={(m) => setToast(m)} />
      )}
      <Toast text={toast} onDone={() => setToast(null)} />
    </div>
  );
}
