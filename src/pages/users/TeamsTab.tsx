import { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { dbRoleName } from "@/app/roles";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { addItem, updateItem } from "@/data/lists";
import { listTeamRows, updateUser, type DbUser } from "@/data/users";
import { FieldBox, Panel, ghostBtn, inputCls, primaryBtn } from "./Panel";

type Team = { id: number; value: string };
type Props = { users: DbUser[]; meId: string; onChanged: (msg: string) => void; onError: (msg: string) => void; reloadKey: number };

// Users page, Teams tab: every active team with its people; add a team or change one (name and members).
// Hidden teams stay on the Lists page. Your own team is changed by another administrator only (the database refuses it).
export function TeamsTab({ users, meId, onChanged, onError, reloadKey }: Props) {
  const { t } = useLanguage();
  const [teams, setTeams] = useState<Team[] | null>(null);
  const [open, setOpen] = useState<Team | "new" | null>(null);

  useEffect(() => { listTeamRows().then(setTeams).catch(() => setTeams([])); }, [reloadKey]);

  const byTeam = useMemo(() => {
    const m = new Map<string, DbUser[]>();
    for (const u of users) if (u.team && u.active) m.set(u.team, [...(m.get(u.team) ?? []), u]);
    return m;
  }, [users]);

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <span className="text-[13px] text-muted">{teams ? `${teams.length} ${t("tabTeams")}` : "…"}</span>
        <button onClick={() => setOpen("new")}
          className="transition-soft inline-flex items-center gap-1.5 rounded-ctl bg-gold px-3.5 py-2 text-[13.5px] font-semibold text-navy hover:brightness-95">
          <Icon name="plus" className="h-4 w-4" />{t("addTeam")}
        </button>
      </div>
      {!teams ? <p className="p-4 text-sm text-muted">{t("loading")}</p> : teams.length === 0 ? (
        <p className="rounded-card border border-line bg-paper p-6 text-center text-sm text-muted">{t("noTeamsYet")}</p>
      ) : (
        <ul className="m-0 grid list-none grid-cols-1 gap-2.5 p-0 md:grid-cols-2 xl:grid-cols-3">
          {teams.map((tm) => {
            const ppl = byTeam.get(tm.value) ?? [];
            const sups = ppl.filter((u) => u.role === "supervisor");
            const lead = sups.length === 1 ? sups[0] : null;
            const rest = ppl.filter((u) => u !== lead);
            return (
              <li key={tm.id}>
                <button onClick={() => setOpen(tm)} className="transition-soft w-full rounded-card border border-line bg-paper p-3.5 text-start shadow-card hover:border-navy-600">
                  <div className="flex items-center gap-2">
                    <b className="flex-1 truncate text-[15px]">{tm.value}</b>
                    <span className="text-[12.5px] text-muted">{t("peopleN").replace("{n}", String(ppl.length))}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {ppl.length === 0 && <span className="text-[12.5px] text-muted">{t("noMembers")}</span>}
                    {lead && <span className="rounded-full bg-gold-50 px-2.5 py-0.5 text-[12.5px] text-gold-700">{t("supervisorIs")} {lead.full_name}</span>}
                    {rest.slice(0, lead ? 3 : 4).map((u) => <span key={u.id} className="rounded-full bg-paper-2 px-2.5 py-0.5 text-[12.5px]">{u.full_name}</span>)}
                    {rest.length > (lead ? 3 : 4) && <span className="rounded-full bg-paper-2 px-2.5 py-0.5 text-[12.5px] text-muted">+{rest.length - (lead ? 3 : 4)}</span>}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {open && (
        <TeamEditor team={open === "new" ? null : open} users={users} meId={meId} taken={(teams ?? []).map((x) => x.value)}
          onClose={() => setOpen(null)} onSaved={(m) => { setOpen(null); onChanged(m); }} onError={onError} />
      )}
    </div>
  );
}

function TeamEditor({ team, users, meId, taken, onClose, onSaved, onError }: {
  team: Team | null; users: DbUser[]; meId: string; taken: string[];
  onClose: () => void; onSaved: (msg: string) => void; onError: (msg: string) => void;
}) {
  const { lang, t } = useLanguage();
  // You cannot move yourself, so you are not in the list (and stay where you are).
  const people = useMemo(() => users.filter((u) => u.active && u.id !== meId), [users, meId]);
  const startIds = useMemo(() => new Set(team ? people.filter((u) => u.team === team.value).map((u) => u.id) : []), [people, team]);
  const [name, setName] = useState(team?.value ?? "");
  const [picked, setPicked] = useState<Set<string>>(startIds);
  const [menu, setMenu] = useState(false);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<StringKey | null>(null);

  const sorted = useMemo(() => {
    const w = q.trim().toLowerCase();
    return people.filter((u) => !w || u.full_name.toLowerCase().includes(w))
      .sort((a, b) => Number(startIds.has(b.id)) - Number(startIds.has(a.id)) || a.full_name.localeCompare(b.full_name));
  }, [people, q, startIds]);
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const chosen = people.filter((u) => picked.has(u.id));

  async function save() {
    const v = name.trim();
    if (!v) return setErr("errName");
    if (v !== team?.value && taken.includes(v)) return setErr("errNameTaken");
    setBusy(true);
    try {
      if (!team) {
        const e = await addItem("team", v, null);
        if (e) { setBusy(false); return setErr(e === "nameTaken" ? "errNameTaken" : "saveFailed"); }
      } else if (v !== team.value) {
        // Renaming moves the team's members with it (the database does that).
        const e = await updateItem(team.id, { value: v });
        if (e) { setBusy(false); return setErr(e === "nameTaken" ? "errNameTaken" : "saveFailed"); }
      }
      for (const u of people) {
        if (picked.has(u.id) && !(startIds.has(u.id))) await updateUser(u.id, { team: v });
        else if (!picked.has(u.id) && startIds.has(u.id)) await updateUser(u.id, { team: null });
      }
      onSaved(t("saved"));
    } catch { onError(t("saveFailed")); } finally { setBusy(false); }
  }

  return (
    <Panel title={team ? team.value : t("addTeam")} onClose={onClose}
      foot={<>
        <button onClick={save} disabled={busy} className={primaryBtn}>{t("saveChanges")}</button>
        <button onClick={onClose} className={ghostBtn}>{t("cancel")}</button>
      </>}>
      <FieldBox label={`${t("teamName")} *`}>
        <input value={name} onChange={(e) => { setName(e.target.value); setErr(null); }} maxLength={60} className={inputCls} autoComplete="off" />
      </FieldBox>
      <div>
        <span className="mb-1 block text-[12.5px] font-semibold text-muted">{t("members")}</span>
        <button type="button" onClick={() => setMenu((m) => !m)} aria-expanded={menu}
          className={`${inputCls} flex items-center justify-between gap-2 text-start`}>
          <span className={`truncate ${chosen.length ? "" : "text-muted"}`}>{chosen.length ? chosen.map((u) => u.full_name).join("، ") : t("pickPeople")}</span>
          <Icon name="chevron" className={`h-4 w-4 flex-none text-muted transition-transform ${menu ? "rotate-180" : ""}`} />
        </button>
        {menu && (
          <div className="mt-1.5 rounded-ctl border border-line bg-paper p-1.5 shadow-card">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("searchPeople")} className={`${inputCls} mb-1.5 py-2`} />
            <ul className="m-0 max-h-[300px] list-none overflow-auto p-0">
              {sorted.map((u) => {
                const on = picked.has(u.id);
                const note = u.team && u.team !== team?.value ? u.team : dbRoleName(u.role, lang);
                return (
                  <li key={u.id}>
                    <label className={`flex cursor-pointer items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-[13.5px] ${on ? "bg-paper-2 font-semibold" : ""}`}>
                      <input type="checkbox" checked={on} onChange={() => toggle(u.id)} className="h-4 w-4 accent-navy" />
                      <span className="flex-1 truncate">{u.full_name}</span>
                      <span className="text-[12px] font-normal text-muted">{note}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        <p className="m-0 mt-1.5 text-[12.5px] text-muted">{t("movesNote")}</p>
      </div>
      {err && <p role="alert" className="m-0 rounded-ctl border border-[#f0c4b8] bg-[#fbe9e3] px-3 py-2.5 text-[13px] text-[#a4402c]">{t(err)}</p>}
    </Panel>
  );
}
