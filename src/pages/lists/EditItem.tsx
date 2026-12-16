import { useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { TransformerCard } from "./TransformerCard";
import { TeamMembers, applyMembers } from "./TeamMembers";
import { listUsers, type DbUser } from "@/data/users";
import { usePerson } from "@/app/session";
import { addItem, deleteItem, listItemHistory, personNames, updateItem, type ListChange, type ListError, type ListItem, type ListKind } from "@/data/lists";

export const KIND_LOOK: Record<ListKind, { icon: IconName; style: { background: string; color: string } }> = {
  team: { icon: "teams", style: { background: "#e7f0fa", color: "#2563a8" } },
  feeder: { icon: "feeder", style: { background: "#e2f4f1", color: "#0f8077" } },
  transformer: { icon: "transformer", style: { background: "#fbf1de", color: "#b07a1e" } },
};

type Props = {
  kind: ListKind; item: ListItem | null; feeders: ListItem[];
  onClose: () => void; onDone: (msg: string) => void;
};

const ERR: Record<ListError, StringKey> = { nameTaken: "errNameTaken", inUse: "errInUse", unknown: "saveFailed" };

// Add or edit one item. Computer: a side panel. Phone: a grey sheet with a white card per part.
export function EditItem({ kind, item, feeders, onClose, onDone }: Props) {
  const { t } = useLanguage();
  const [name, setName] = useState(item?.value ?? "");
  const [feeder, setFeeder] = useState<number | "">(item?.feeder_id ?? "");
  const [active, setActive] = useState(item?.active ?? true);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hist, setHist] = useState<ListChange[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  // Team members (teams only): the active people other than you, and who is ticked.
  const me = usePerson();
  const [people, setPeople] = useState<DbUser[]>([]);
  const [before, setBefore] = useState<Set<string>>(new Set());
  const [picked, setPicked] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (kind !== "team") return;
    listUsers().then((all) => {
      const list = all.filter((u) => u.active && u.id !== me.id);
      const mine = new Set(item ? list.filter((u) => u.team === item.value).map((u) => u.id) : []);
      setPeople(list); setBefore(mine); setPicked(mine);
    }).catch(() => {});
  }, [kind, item, me.id]);
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  useEffect(() => {
    if (!item) return;
    listItemHistory(item.id).then(async (h) => { setHist(h); setNames(await personNames(h.map((c) => c.changed_by ?? ""))); }).catch(() => setHist([]));
  }, [item]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const isTr = kind === "transformer";
  const title = t(item ? ({ team: "editTeam", feeder: "editFeeder", transformer: "editTr" } as const)[kind] : ({ team: "newTeam", feeder: "newFeeder", transformer: "newTr" } as const)[kind]);
  const used = item ? item.people + item.installations + item.transformers : 0;
  const stats: [number, StringKey][] = !item ? [] : kind === "team" ? [[item.people, "pplStat"], [item.installations, "instStat"]]
    : kind === "feeder" ? [[item.transformers, "trsStat"], [item.installations, "instStat"]] : [[item.installations, "instStat"]];
  const feederName = (id: number | null) => feeders.find((f) => f.id === id)?.value ?? t("noFeeder");
  const shownFeeders = feeders.filter((f) => f.active || f.id === item?.feeder_id);
  const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Baghdad" }).replace(",", "");
  const line = (c: ListChange) =>
    c.action === "rename" ? t("lhRename").replace("{a}", c.old_value ?? "").replace("{b}", c.new_value ?? "")
    : c.action === "feeder" ? t("lhFeeder").replace("{a}", c.old_value ?? t("noFeeder")).replace("{b}", c.new_value ?? t("noFeeder"))
    : c.action === "hide" ? t("lhHide") : c.action === "show" ? t("lhShow") : t("lhAdd");

  async function save() {
    setErr(null);
    const value = name.replace(/\s+/g, " ").trim();
    if (!value) return setErr(t("errName"));
    if (isTr && !item && feeder === "") return setErr(t("errNoFeeder"));
    setBusy(true);
    let e: ListError | null;
    if (!item) e = await addItem(kind, value, feeder === "" ? null : feeder);
    else {
      const membersChanged = kind === "team" && (picked.size !== before.size || [...picked].some((id) => !before.has(id)));
      const patch: { value?: string; active?: boolean; feeder_id?: number | null } = {};
      if (value !== item.value) patch.value = value;
      if (active !== item.active) patch.active = active;
      if (isTr && (feeder === "" ? null : feeder) !== item.feeder_id) patch.feeder_id = feeder === "" ? null : feeder;
      if (!Object.keys(patch).length && !membersChanged) { setBusy(false); return onClose(); }
      e = Object.keys(patch).length ? await updateItem(item.id, patch) : null;
    }
    if (!e && kind === "team") {
      // A renamed team already moved its members; only the ticks that changed are written.
      try { await applyMembers(people, before, picked, value); } catch { setBusy(false); return setErr(t("saveFailed")); }
    }
    setBusy(false);
    if (e) return setErr(t(ERR[e]));
    onDone(t("saved"));
  }
  async function remove() {
    if (!item) return;
    setBusy(true);
    const e = await deleteItem(item.id);
    setBusy(false);
    if (e) return setErr(t(ERR[e]));
    onDone(t("deleted"));
  }

  const look = KIND_LOOK[kind];
  const card = "rounded-tile border border-line bg-paper p-3.5 md:rounded-none md:border-0 md:bg-transparent md:p-0";
  const lab = "mb-2 block text-[12.5px] font-bold text-muted md:text-[13.5px] md:text-ink";
  const box = "w-full rounded-ctl border border-line bg-paper-2 px-3 py-3 text-[15px] outline-none focus:border-navy-600 focus:bg-paper md:bg-paper md:py-2.5 md:text-sm";

  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-navy-900/35" onClick={onClose} />
      <div className="absolute inset-x-0 bottom-0 flex max-h-[92%] flex-col rounded-t-[26px] bg-paper-2 shadow-[0_-10px_30px_rgba(3,20,42,.2)] md:inset-y-0 md:bottom-auto md:start-auto md:end-0 md:h-full md:max-h-none md:w-[420px] md:rounded-none md:bg-paper md:shadow-[0_0_40px_-12px_rgba(3,20,42,.45)]">
        <div className="mx-auto mb-0.5 mt-2 h-1 w-10 flex-none rounded bg-[#cfd7e2] md:hidden" />
        <div className="flex flex-none items-center gap-2.5 px-3.5 pb-3 pt-1.5 md:gap-3 md:border-b md:border-line md:px-5 md:py-[18px]">
          <span className="grid h-10 w-10 flex-none place-items-center rounded-[12px] md:h-12 md:w-12 md:rounded-[14px]" style={look.style}>
            <Icon name={look.icon} className="h-5 w-5 md:h-[23px] md:w-[23px]" />
          </span>
          <div className="min-w-0 flex-1">
            <b className="block text-base leading-snug md:text-[17px]">{title}</b>
            {item && <small className="block truncate text-[12.5px] text-muted"><bdi>{item.value}</bdi></small>}
          </div>
          <button onClick={onClose} aria-label={t("cancel")} className="grid h-[34px] w-[34px] flex-none place-items-center rounded-full bg-[#e1e7ef] md:rounded-[10px] md:border md:border-line md:bg-paper">
            <Icon name="x" className="h-[15px] w-[15px]" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-auto px-3.5 pb-3.5 pt-0.5 md:gap-4 md:px-5 md:py-4">
          <div className={card}>
            <label className={lab} htmlFor="li-name">{t("colName")}</label>
            <input id="li-name" dir="ltr" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} autoComplete="off" className={box} />
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted">{t("nameHint")}{item ? " " + t(kind === "team" ? "renameTeam" : "renameOther") : ""}</p>
            {isTr && (
              <>
                <label className={`${lab} mt-3`} htmlFor="li-feeder">{t("feederOf")}</label>
                <select id="li-feeder" dir="ltr" value={feeder} onChange={(e) => setFeeder(e.target.value === "" ? "" : Number(e.target.value))} className={box}>
                  <option value="">{item ? t("noFeeder") : t("pickFeeder")}</option>
                  {shownFeeders.map((f) => <option key={f.id} value={f.id}>{f.value}</option>)}
                </select>
              </>
            )}
          </div>

          {kind === "team" && (
            <div className={card}><TeamMembers people={people} team={item?.value ?? null} picked={picked} onToggle={toggle} box={box} lab={lab} /></div>
          )}

          {item && (
            <>
              <div className={`${card} md:rounded-tile md:border md:border-line md:px-3.5 md:py-3`}>
                <div className="flex items-center justify-between gap-3">
                  <div><b className="block text-[14.5px] md:text-sm">{t("showT")}</b><span className="text-[12.5px] text-muted">{active ? t("showOn") : t("showOff")}</span></div>
                  <button type="button" role="switch" aria-checked={active} aria-label={t("showT")} onClick={() => setActive((a) => !a)}
                    className={`relative h-[26px] w-[46px] flex-none rounded-full transition-soft ${active ? "bg-[#2c8650]" : "bg-line"}`}>
                    <span className={`absolute top-[3px] h-5 w-5 rounded-full bg-white shadow transition-all ${active ? "[inset-inline-start:23px]" : "[inset-inline-start:3px]"}`} />
                  </button>
                </div>
              </div>
              <div className={card}>
                <span className={lab}>{t("useT")}</span>
                <div className={`grid gap-2 ${stats.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
                  {stats.map(([n, k]) => (
                    <div key={k} className="rounded-ctl bg-paper-2 px-3 py-2.5"><b className="block text-[20px] leading-tight">{n}</b><span className="text-[12px] text-muted">{t(k)}</span></div>
                  ))}
                </div>
                {isTr && <p className="mt-2 text-[12.5px] text-muted">{t("colFeeder")}: <bdi>{feederName(item.feeder_id)}</bdi></p>}
              </div>
              {isTr && <TransformerCard id={item.id} card={card} lab={lab} />}
              <div className={card}>
                <span className={lab}>{t("history")}</span>
                {hist === null ? <p className="m-0 text-[13px] text-muted">{t("loading")}</p> : hist.length === 0 ? <p className="m-0 text-[13px] text-muted">{t("noHistory")}</p> : (
                  <ol className="m-0 flex list-none flex-col p-0">
                    {hist.map((c) => (
                      <li key={c.id} className="border-t border-line py-2 text-[13px] first:border-t-0 first:pt-0">
                        <b className="font-semibold">{line(c)}</b>
                        <span className="block text-[11.5px] text-muted">{c.changed_by && <>{t("by")} <bdi>{names[c.changed_by] ?? "—"}</bdi> · </>}<bdi dir="ltr">{when(c.created_at)}</bdi></span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
              <div>
                <button type="button" onClick={remove} disabled={busy || used > 0}
                  className="flex w-full items-center justify-center gap-2 rounded-tile border border-line bg-paper py-3 text-[14.5px] font-semibold text-[#a4402c] disabled:cursor-not-allowed disabled:text-[#c9b2ac] md:border-dashed md:border-[#f0c4b8]">
                  <Icon name="trash" className="h-[17px] w-[17px]" />{t("deleteBtn")}
                </button>
                <p className="mt-1.5 text-center text-[12px] text-muted">{used > 0 ? t("delNo") : t("delOk")}</p>
              </div>
            </>
          )}
          {err && <p role="alert" className="m-0 rounded-ctl border border-[#f0c4b8] bg-[#fbe9e3] px-3 py-2 text-[13px] text-[#a4402c]">{err}</p>}
        </div>

        <div className="flex flex-none gap-2.5 border-t border-line bg-paper px-3.5 pb-4 pt-3 md:px-5 md:pb-3.5">
          <button onClick={save} disabled={busy} className="transition-soft flex-1 rounded-ctl bg-navy py-3 text-sm font-semibold text-white hover:bg-navy-700 disabled:opacity-60">{t(item ? "saveBtn" : "addBtn")}</button>
          <button onClick={onClose} className="flex-1 rounded-ctl border border-line bg-paper py-3 text-sm font-semibold">{t("cancel")}</button>
        </div>
      </div>
    </div>
  );
}
