import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { usePerson } from "@/app/session";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { listTickets, TICKET_STATUSES, ticketEngineers, type Ticket, type TicketEngineer, type TicketStatus } from "@/data/tickets";
import { Toast } from "@/pages/users/Toast";
import { ago } from "@/pages/meters/metersModel";
import { LIVE_STATUSES, myTickets, NO_TICKET_FILTERS, ticketCounts, ticketsShown, type TicketFilters } from "./ticketsModel";
import { PriorityChip, StatusChip } from "./ticketBits";
import { TicketPanel } from "./TicketPanel";

const useWide = () => {
  const [wide, setWide] = useState(() => window.matchMedia("(min-width: 1024px)").matches);
  useEffect(() => {
    const m = window.matchMedia("(min-width: 1024px)"), f = () => setWide(m.matches);
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return wide;
};

// The Tickets page (phase 25): every technical ticket with its status, priority and engineer. The control room and
// the admin assign and move tickets; an engineer starts with their own tickets; office and managers only read.
export function TicketsPage() {
  const { t, lang } = useLanguage();
  const me = usePerson();
  const canAct = me.role === "control" || me.role === "admin";
  const isEng = me.role === "engineer";
  const wide = useWide();
  const [sp, setSp] = useSearchParams();
  const [rows, setRows] = useState<Ticket[] | null>(null);
  const [engs, setEngs] = useState<TicketEngineer[]>([]);
  const [failed, setFailed] = useState(false);
  const [f, setF] = useState<TicketFilters>(NO_TICKET_FILTERS);
  const [mine, setMine] = useState(isEng);
  const [open, setOpen] = useState<string | null>(() => sp.get("open"));
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [r, e] = await Promise.all([listTickets(), ticketEngineers().catch(() => [])]);
      setRows(r); setEngs(e); setFailed(false);
    } catch { setFailed(true); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 60_000);
    return () => clearInterval(id);
  }, [load]);
  useEffect(() => { if (sp.has("open")) setSp({}, { replace: true }); }, [sp, setSp]);

  const teams = useMemo(() => [...new Set((rows ?? []).map((r) => r.team))].sort(), [rows]);
  const shown = useMemo(() => ticketsShown(rows ?? [], f), [rows, f]);
  const counts = useMemo(() => ticketCounts(rows ?? [], f), [rows, f]);
  const minelist = useMemo(() => myTickets(rows ?? [], me.id), [rows, me.id]);
  const up = <K extends keyof TicketFilters>(k: K, v: TicketFilters[K]) => setF((x) => ({ ...x, [k]: v }));
  const openRow = rows?.find((r) => r.id === open) ?? null;
  const select = "h-10 rounded-ctl border border-line bg-paper px-3 text-[13.5px] outline-none";
  const issue = (r: Ticket) => t(`mtR_${r.issue_reason}` as StringKey);
  const eng = (r: Ticket) => r.engineer_name ? <bdi>{r.engineer_name}</bdi> : <span className="rounded-full bg-paper-3 px-2 py-0.5 text-[11.5px] font-semibold text-muted">{t("tcNoEng")}</span>;
  const narrow = openRow && wide;

  const chips = (
    <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label={t("tcColStatus")}>
      {(["all", ...TICKET_STATUSES] as (TicketStatus | "all")[]).map((s) => {
        const on = f.status === s, later = s !== "all" && !LIVE_STATUSES.includes(s);
        return (
          <button key={s} type="button" onClick={() => up("status", s)} aria-pressed={on} title={later ? t("tcSoon") : undefined}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] ${on ? "bg-navy font-semibold text-white" : later ? "border border-dashed border-line-2 text-muted" : "border border-line bg-paper text-ink"}`}>
            <b className="tabular-nums">{counts[s]}</b>{s === "all" ? t("tcAll") : t(`tcSt_${s}` as StringKey)}
          </button>
        );
      })}
    </div>
  );

  const filters = (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <select value={f.engineer} onChange={(e) => up("engineer", e.target.value)} aria-label={t("tcAllEng")} className={select}>
        <option value="all">{t("tcAllEng")}</option>
        <option value="none">{t("tcNoEng")}</option>
        {engs.map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}
      </select>
      <select value={f.priority} onChange={(e) => up("priority", e.target.value as TicketFilters["priority"])} aria-label={t("tcPriAll")} className={select}>
        <option value="all">{t("tcPriAll")}</option><option value="urgent">{t("tcPr_urgent")}</option><option value="normal">{t("tcPr_normal")}</option>
      </select>
      <select value={f.team} onChange={(e) => up("team", e.target.value)} aria-label={t("tcAllTeams")} className={select}>
        <option value="all">{t("tcAllTeams")}</option>{teams.map((x) => <option key={x} value={x}>{x}</option>)}
      </select>
      <label className="flex h-10 min-w-[220px] flex-1 items-center gap-2 rounded-ctl border border-line bg-paper px-3">
        <Icon name="search" className="h-4 w-4 text-muted" />
        <input value={f.q} onChange={(e) => up("q", e.target.value)} placeholder={t("tcSearch")} aria-label={t("tcSearch")} className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none" />
      </label>
    </div>
  );

  const table = (
    <div className="hidden overflow-hidden rounded-tile border border-line bg-paper md:block">
      <table className="w-full border-collapse text-[13px]">
        <thead>
          <tr className="bg-paper-2 text-xs text-muted">
            {(["tcColTicket", "tcColMeter", ...(narrow ? [] : ["tcColIssue", "tcColPri"]), "tcColEng", "tcColStatus", ...(narrow ? [] : ["tcColAge"])] as StringKey[]).map((k) => <th key={k} className="px-3 py-2.5 text-start font-semibold">{t(k)}</th>)}
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.id} onClick={() => setOpen(r.id)} aria-selected={r.id === open}
              className={`cursor-pointer border-t border-line ${r.id === open ? "bg-gold-50 shadow-[inset_3px_0_0_#d49836] rtl:shadow-[inset_-3px_0_0_#d49836]" : "hover:bg-paper-2"} ${r.status === "closed" ? "text-muted" : ""}`}>
              <td className="whitespace-nowrap px-3 py-2.5 font-semibold"><bdi>{r.code}</bdi></td>
              <td className="max-w-[240px] px-3 py-2.5"><b className="block truncate font-semibold"><bdi>{r.customer_name || r.customer_account || "—"}</bdi></b><small className="block text-[11.5px] text-muted"><bdi>{r.task_id}</bdi></small></td>
              {!narrow && <td className="px-3 py-2.5">{issue(r)}</td>}
              {!narrow && <td className="px-3 py-2.5"><PriorityChip p={r.priority} /></td>}
              <td className="px-3 py-2.5">{eng(r)}</td>
              <td className="px-3 py-2.5"><StatusChip s={r.status} /></td>
              {!narrow && <td className="whitespace-nowrap px-3 py-2.5">{ago(r.opened_at, lang)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  const card = (r: Ticket, assignedLine = false) => (
    <button key={r.id} type="button" onClick={() => setOpen(r.id)} className="rounded-tile border border-line bg-paper p-3 text-start shadow-card">
      <span className="flex items-center justify-between gap-2"><b className="text-[15px]"><bdi>{r.code}</bdi></b><PriorityChip p={r.priority} /></span>
      <span className="mt-0.5 block truncate text-[12.5px] text-muted"><bdi>{r.task_id}</bdi> · <bdi>{r.customer_name || r.customer_account}</bdi></span>
      <span className="block truncate text-[12.5px] text-muted">{issue(r)}{r.area && <> · <bdi>{r.area}</bdi></>}</span>
      <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <StatusChip s={r.status} />
        {!assignedLine && eng(r)}
        {assignedLine && r.assigned_at && <span className="inline-flex items-center gap-1 rounded-full bg-paper-3 px-2 py-0.5 text-[11.5px] font-semibold text-muted"><Icon name="clock" className="h-3 w-3" />{t("tcAssignedAgo").replace("{a}", ago(r.assigned_at, lang))}</span>}
      </span>
    </button>
  );

  const list = (
    <div className="min-w-0">
      {isEng && (
        <span className="mb-3 inline-flex gap-0.5 rounded-ctl bg-paper-3 p-[3px]" role="group">
          {([[true, t("tcNewForMe").replace("{n}", String(minelist.length))], [false, t("tcAllTickets")]] as [boolean, string][]).map(([v, l]) => (
            <button key={l} type="button" onClick={() => setMine(v)} aria-pressed={mine === v}
              className={`rounded-[9px] px-3 py-1.5 text-[13px] font-semibold ${mine === v ? "bg-paper text-navy shadow-card" : "text-muted"}`}>{l}</button>
          ))}
        </span>
      )}
      {isEng && mine ? (
        minelist.length ? <div className="grid gap-2 md:grid-cols-2">{minelist.map((r) => card(r, true))}</div>
          : <p className="rounded-card border border-line bg-paper p-6 text-center text-sm text-muted">{t("tcMyNone")}</p>
      ) : (
        <>
          {chips}
          {filters}
          {!shown.length ? <p className="rounded-card border border-line bg-paper p-6 text-center text-sm text-muted">{rows?.length ? t("tcEmpty") : t("tcNone")}</p> : (
            <>{table}<div className="flex flex-col gap-2 md:hidden">{shown.map((r) => card(r))}</div></>
          )}
        </>
      )}
    </div>
  );

  return (
    <div>
      {failed && !rows ? (
        <p className="rounded-card border border-[#f0c4b8] bg-[#fbe9e3] p-4 text-sm text-[#a4402c]">{t("hxLoadFailed")}</p>
      ) : !rows ? (
        <p className="p-4 text-sm text-muted">{t("loading")}</p>
      ) : (
        <div className={narrow ? "grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_400px]" : ""}>
          {list}
          {openRow && (
            <div className={wide ? "sticky top-0 h-[calc(100vh-150px)] min-h-[480px]" : ""}>
              <TicketPanel key={`${openRow.id}-${openRow.status}-${openRow.engineer_id}`} ticket={openRow} canAct={canAct} wide={wide}
                onClose={() => setOpen(null)} onChanged={(msg) => { setToast(msg); void load(); }} />
            </div>
          )}
        </div>
      )}
      <Toast text={toast} onDone={() => setToast(null)} />
    </div>
  );
}
