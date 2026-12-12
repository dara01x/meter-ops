import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StockTeam } from "@/data/stock";
import { fill, type Attention } from "./stockModel";

const SHOW = 50;

// By team (phase 27): issued, installed, with them now, returned, damaged; and the meters that need attention.
export function TeamsView({ teams, att, onOpen }: { teams: StockTeam[]; att: Attention[]; onOpen: (serial: string) => void }) {
  const { t } = useLanguage();
  const [all, setAll] = useState(false);
  const rows = teams.filter((x) => x.issued || x.installed || x.with_now || x.returned || x.damaged);
  const sum = (k: keyof Omit<StockTeam, "team">) => rows.reduce((s, x) => s + x[k], 0);
  const cols = ["issued", "installed", "with_now", "returned", "damaged"] as const;
  const heads = ["skTmIssued", "skTmInstalled", "skTmWith", "skTmReturned", "skTmDamaged"] as const;
  const text = (a: Attention) => a.kind === "other_team" ? fill(t("skAtt_other"), { team: a.team ?? "—", other: a.other ?? "—", task: a.task ?? "" })
    : a.kind === "no_record" ? fill(t("skAtt_no"), { task: a.task ?? "", team: a.team ?? "—" }) : fill(t("skAtt_long"), { team: a.team ?? "—", n: a.days });
  const list = all ? att : att.slice(0, SHOW);

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="overflow-x-auto rounded-tile border border-line bg-paper">
        {!rows.length ? <p className="m-0 p-6 text-center text-sm text-muted">{t("skTmNone")}</p> : (
          <table className="w-full border-collapse text-[13px]">
            <thead><tr className="bg-paper-2 text-xs text-muted"><th className="px-3 py-2.5 text-start font-semibold">{t("skTmTeam")}</th>{heads.map((h) => <th key={h} className="px-3 py-2.5 text-end font-semibold">{t(h)}</th>)}</tr></thead>
            <tbody>
              {rows.map((x) => (
                <tr key={x.team} className="border-t border-line">
                  <td className="px-3 py-2.5 font-semibold"><bdi>{x.team}</bdi></td>
                  {cols.map((c) => <td key={c} className={`px-3 py-2.5 text-end tabular-nums ${c === "with_now" && x[c] ? "font-semibold text-[#1d5a9c]" : ""} ${c === "damaged" && x[c] ? "text-bad" : ""}`}>{x[c]}</td>)}
                </tr>
              ))}
              <tr className="border-t-2 border-line bg-paper-2 font-semibold"><td className="px-3 py-2.5">{t("skTmTotal")}</td>{cols.map((c) => <td key={c} className="px-3 py-2.5 text-end tabular-nums">{sum(c)}</td>)}</tr>
            </tbody>
          </table>
        )}
      </div>
      <div className="rounded-tile border border-[#f2dcb0] bg-[#fffaf0] p-3">
        <h3 className="m-0 mb-2 flex items-center gap-1.5 text-[14px] font-semibold text-warn"><Icon name="alert" className="h-4 w-4" />{t("skAttT")}{att.length > 0 && <span className="tabular-nums">({att.length})</span>}</h3>
        {!att.length ? <p className="m-0 text-[13px] text-muted">{t("skAttNone")}</p> : (
          <ul className="m-0 flex list-none flex-col p-0">
            {list.map((a) => (
              <li key={`${a.kind}-${a.serial}`} className="border-b border-[#f2dcb0] last:border-b-0">
                <button type="button" onClick={() => onOpen(a.serial)} className="flex w-full flex-wrap items-baseline gap-x-2 py-1.5 text-start text-[12.5px] hover:underline">
                  <b className="font-mono font-semibold" dir="ltr">{a.serial}</b><span className="text-ink"><bdi>{text(a)}</bdi></span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {att.length > SHOW && !all && <button type="button" onClick={() => setAll(true)} className="mt-1 text-[12.5px] font-semibold text-navy underline">{fill(t("skAttMore"), { n: att.length - SHOW })}</button>}
        <p className="m-0 mt-2 text-[12px] text-muted">{t("skAttNote")}</p>
      </div>
    </div>
  );
}
