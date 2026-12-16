import { useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { dbRoleName } from "@/app/roles";
import { useLanguage } from "@/i18n/LanguageContext";
import { updateUser, type DbUser } from "@/data/users";

// A team's members: a dropdown with ticks and search (Lists page → team panel, 2026-12-16).
// You are never in the list: your own team is changed by another administrator only (the database refuses it).
export function TeamMembers({ people, team, picked, onToggle, box, lab }: {
  people: DbUser[]; team: string | null; picked: Set<string>; onToggle: (id: string) => void; box: string; lab: string;
}) {
  const { lang, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const w = q.trim().toLowerCase();
    return people.filter((u) => !w || u.full_name.toLowerCase().includes(w))
      .sort((a, b) => Number(b.team === team && !!team) - Number(a.team === team && !!team) || a.full_name.localeCompare(b.full_name));
  }, [people, q, team]);
  const chosen = people.filter((u) => picked.has(u.id));

  return (
    <div>
      <span className={lab}>{t("members")}</span>
      <button type="button" onClick={() => setOpen((m) => !m)} aria-expanded={open} className={`${box} flex items-center justify-between gap-2 text-start`}>
        <span className={`truncate ${chosen.length ? "" : "text-muted"}`}>{chosen.length ? chosen.map((u) => u.full_name).join("، ") : t("pickPeople")}</span>
        <Icon name="chevron" className={`h-4 w-4 flex-none text-muted transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="mt-1.5 rounded-ctl border border-line bg-paper p-1.5 shadow-card">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("searchPeople")} className={`${box} mb-1.5 py-2`} />
          <ul className="m-0 max-h-[300px] list-none overflow-auto p-0">
            {shown.map((u) => {
              const on = picked.has(u.id);
              const note = u.team && u.team !== team ? u.team : dbRoleName(u.role, lang);
              return (
                <li key={u.id}>
                  <label className={`flex cursor-pointer items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-[13.5px] ${on ? "bg-paper-2 font-semibold" : ""}`}>
                    <input type="checkbox" checked={on} onChange={() => onToggle(u.id)} className="h-4 w-4 accent-navy" />
                    <span className="flex-1 truncate">{u.full_name}</span>
                    <span className="text-[12px] font-normal text-muted">{note}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <p className="m-0 mt-1.5 text-[12px] text-muted">{t("movesNote")}</p>
    </div>
  );
}

/** Move the ticked people into the team and the unticked former members out of it. */
export async function applyMembers(people: DbUser[], before: Set<string>, picked: Set<string>, team: string): Promise<void> {
  for (const u of people) {
    if (picked.has(u.id) && !before.has(u.id)) await updateUser(u.id, { team });
    else if (!picked.has(u.id) && before.has(u.id)) await updateUser(u.id, { team: null });
  }
}
