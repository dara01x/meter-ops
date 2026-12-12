import type { ReactNode } from "react";

// Small pieces shared by the two dashboards: a figure card, a panel, a column chart and a table.

export function Kpi({ value, label, sub, tone = "text-ink", subTone = "text-muted" }: { value: ReactNode; label: string; sub?: ReactNode; tone?: string; subTone?: string }) {
  return (
    <div className="min-w-0 rounded-tile border border-line bg-paper px-3 py-2.5 shadow-card">
      <b className={`block truncate text-[22px] font-semibold tabular-nums leading-tight ${tone}`}>{value}</b>
      <span className="block text-[12px] text-muted">{label}</span>
      {sub != null && sub !== "" && <small className={`mt-0.5 block truncate text-[11px] ${subTone}`}>{sub}</small>}
    </div>
  );
}

export function Panel({ title, note, children, className = "" }: { title: ReactNode; note?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-card border border-line bg-paper p-3.5 shadow-card ${className}`}>
      <h3 className="m-0 mb-2.5 flex flex-wrap items-center gap-2 text-[14px] font-semibold">{title}{note && <small className="ms-auto text-[11.5px] font-normal text-muted">{note}</small>}</h3>
      {children}
    </section>
  );
}

export type Col = { label: string; title: string; segs: { v: number; cls: string }[] };

/** Stacked columns; the first segment sits at the bottom. Labels are thinned out when there are many columns. */
export function Columns({ cols, legend }: { cols: Col[]; legend: { cls: string; text: string }[] }) {
  const max = Math.max(1, ...cols.map((c) => c.segs.reduce((s, x) => s + x.v, 0)));
  const every = cols.length <= 14 ? 1 : Math.ceil(cols.length / 10);
  return (
    <div>
      <div className="flex h-[160px] items-end gap-[3px] border-b border-line pt-5" dir="ltr">
        {cols.map((c, i) => {
          const total = c.segs.reduce((s, x) => s + x.v, 0);
          return (
            <div key={i} title={c.title} className="relative flex h-full min-w-0 flex-1 flex-col-reverse">
              {c.segs.map((s, k) => s.v > 0 && <i key={k} className={`block w-full ${s.cls} ${k === c.segs.length - 1 || c.segs.slice(k + 1).every((x) => !x.v) ? "rounded-t-[4px]" : ""}`} style={{ height: `${(s.v / max) * 100}%` }} />)}
              {total > 0 && cols.length <= 31 && <em className="absolute inset-x-0 text-center text-[10.5px] not-italic text-muted" style={{ bottom: `calc(${(total / max) * 100}% + 2px)` }}>{total}</em>}
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex gap-[3px] text-[10.5px] text-muted" dir="ltr">
        {cols.map((c, i) => <span key={i} className="min-w-0 flex-1 truncate text-center">{i % every === 0 ? c.label : ""}</span>)}
      </div>
      <div className="mt-2 flex flex-wrap gap-3 text-[11.5px] text-muted">
        {legend.map((l) => <span key={l.text} className="inline-flex items-center gap-1.5"><i className={`inline-block h-2.5 w-2.5 rounded-[3px] ${l.cls}`} />{l.text}</span>)}
      </div>
    </div>
  );
}

/** A simple table; numbers line up at the end. total: a bold last row. */
export function Table({ head, rows, total }: { head: string[]; rows: ReactNode[][]; total?: ReactNode[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[12.5px]">
        <thead><tr className="bg-paper-2 text-[11.5px] text-muted">{head.map((h, i) => <th key={i} className={`whitespace-nowrap px-2.5 py-2 font-semibold ${i ? "text-end" : "text-start"}`}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, k) => <tr key={k} className="border-t border-line">{r.map((c, i) => <td key={i} className={`px-2.5 py-2 ${i ? "whitespace-nowrap text-end tabular-nums" : "text-start"}`}>{c}</td>)}</tr>)}
          {total && <tr className="border-t-2 border-line bg-paper-2 font-semibold">{total.map((c, i) => <td key={i} className={`px-2.5 py-2 ${i ? "whitespace-nowrap text-end tabular-nums" : "text-start"}`}>{c}</td>)}</tr>}
        </tbody>
      </table>
    </div>
  );
}
