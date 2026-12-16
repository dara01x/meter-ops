import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useHeaderAction } from "@/components/layout/HeaderAction";
import { useLanguage } from "@/i18n/LanguageContext";
import { countText } from "@/i18n/plural";
import type { StringKey } from "@/i18n/strings";
import { listItems, type ListItem, type ListKind } from "@/data/lists";
import { Toast } from "@/pages/users/Toast";
import { EditItem, KIND_LOOK } from "./EditItem";
import { PlanAmounts } from "./PlanAmounts";

const TABS: { kind: ListKind; label: StringKey; add: StringKey; search: StringKey }[] = [
  { kind: "team", label: "listTeams", add: "newTeam", search: "searchTeams" },
  { kind: "feeder", label: "listFeeders", add: "newFeeder", search: "searchFeeders" },
  { kind: "transformer", label: "listTrs", add: "newTr", search: "searchTrs" },
];
const fold = (s: string) => s.toLowerCase().replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ").trim();

function HiddenPill() {
  const { t } = useLanguage();
  return <span className="whitespace-nowrap rounded-full bg-[#fbf1de] px-2.5 py-[3px] text-xs font-semibold text-[#8a5f13]">{t("hidden")}</span>;
}

// The administrator's lists: teams, feeders and transformers offered in the pickers.
export function ListsPage() {
  const { lang, t } = useLanguage();
  const [items, setItems] = useState<ListItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [kind, setKind] = useState<ListKind>("team");
  const [q, setQ] = useState("");
  const [feederChip, setFeederChip] = useState<number | null>(null);
  const [edit, setEdit] = useState<ListItem | "new" | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setItems(await listItems()); setFailed(false); } catch { setFailed(true); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const tab = TABS.find((x) => x.kind === kind)!;
  const openNew = useCallback(() => setEdit("new"), []);
  useHeaderAction({ label: t(tab.add), onClick: openNew });

  const of = (k: ListKind) => (items ?? []).filter((i) => i.kind === k);
  const feeders = of("feeder");
  const feederName = (id: number | null) => feeders.find((f) => f.id === id)?.value ?? t("noFeeder");
  const shown = useMemo(() => {
    const words = fold(q).split(" ").filter(Boolean);
    return (items ?? []).filter((i) => i.kind === kind
      && (kind !== "transformer" || feederChip === null || i.feeder_id === feederChip)
      && words.every((w) => fold(i.value).includes(w)));
  }, [items, kind, q, feederChip]);
  const total = of(kind).length;

  const pick = (k: ListKind) => { setKind(k); setQ(""); setFeederChip(null); };
  const sub = (i: ListItem) => i.kind === "team" ? `${countText(lang, i.people, "people")} · ${countText(lang, i.installations, "installs")}`
    : i.kind === "feeder" ? `${countText(lang, i.transformers, "trs")} · ${countText(lang, i.installations, "installs")}`
    : countText(lang, i.installations, "installs") + (i.active ? "" : ` · ${t("hidden")}`);

  const Tile = ({ i, size = 38 }: { i: ListItem; size?: number }) => (
    <span className={`grid flex-none place-items-center rounded-[12px] ${i.active ? "" : "opacity-60 grayscale"}`} style={{ ...KIND_LOOK[i.kind].style, width: size, height: size }}>
      <Icon name={KIND_LOOK[i.kind].icon} className="h-[19px] w-[19px]" />
    </span>
  );
  const Row = ({ i }: { i: ListItem }) => (
    <button onClick={() => setEdit(i)} aria-label={`${t("edit")}: ${i.value}`} className="flex w-full items-center gap-3 border-t border-line px-3 py-[11px] text-start first:border-t-0">
      <Tile i={i} />
      <span className="min-w-0 flex-1">
        <b className={`block text-[15px] leading-snug ${i.active ? "" : "text-muted"}`}><bdi>{i.value}</bdi></b>
        <small className="block truncate text-[12.5px] text-muted">{sub(i)}</small>
      </span>
      <span className="text-[#b3bfcc]"><Icon name="arrow" className="h-4 w-4 rtl:-scale-x-100" /></span>
    </button>
  );
  const Group = ({ title, count, rows }: { title: React.ReactNode; count?: string; rows: ListItem[] }) => rows.length ? (
    <section className="mb-4">
      <div className="mb-[7px] flex items-baseline justify-between px-1 text-[12.5px] font-bold text-muted"><span>{title}</span>{count && <span className="font-medium">{count}</span>}</div>
      <div className="overflow-hidden rounded-[18px] border border-line bg-paper shadow-card">{rows.map((i) => <Row key={i.id} i={i} />)}</div>
    </section>
  ) : null;

  return (
    <div>
      {/* Computer: tabs + add on one row */}
      <div className="mb-3.5 hidden items-center gap-3 md:flex">
        <div className="flex max-w-[560px] flex-1 gap-1 rounded-tile border border-line bg-paper p-1 shadow-card" role="group">
          {TABS.map((x) => {
            const on = x.kind === kind;
            return (
              <button key={x.kind} onClick={() => pick(x.kind)} aria-pressed={on}
                className={`transition-soft flex flex-1 items-center justify-center gap-2 rounded-ctl px-3 py-[9px] text-sm ${on ? "bg-navy font-semibold text-white shadow-[0_6px_14px_-8px_rgba(5,30,57,.6)]" : "text-muted"}`}>
                <span className={on ? "text-gold" : ""}><Icon name={KIND_LOOK[x.kind].icon} className="h-[18px] w-[18px]" /></span>
                {t(x.label)}
                <span className={`rounded-full px-2 text-xs font-semibold ${on ? "bg-white/[.14] text-white" : "bg-paper-2"}`}>{of(x.kind).length}</span>
              </button>
            );
          })}
        </div>
        <button onClick={openNew} className="transition-soft ms-auto inline-flex items-center gap-2 rounded-ctl bg-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy-700">
          <Icon name="plus" className="h-[17px] w-[17px]" />{t(tab.add)}
        </button>
      </div>

      {/* Phone: compact segmented tabs (the + is in the header) */}
      <div className="mb-3 grid grid-cols-3 gap-[3px] rounded-[14px] bg-[#e6ebf2] p-[3px] md:hidden" role="group">
        {TABS.map((x) => {
          const on = x.kind === kind;
          return (
            <button key={x.kind} onClick={() => pick(x.kind)} aria-pressed={on}
              className={`flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[11px] px-1 py-2 text-[13px] ${on ? "bg-paper font-semibold text-ink shadow-[0_2px_6px_-2px_rgba(5,30,57,.25)]" : "text-muted"}`}>
              {t(x.label)}<span className={`text-[11px] font-semibold ${on ? "text-gold-700" : ""}`}>{of(x.kind).length}</span>
            </button>
          );
        })}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2.5 md:mb-3.5">
        <div className="flex min-w-0 flex-1 basis-[240px] items-center gap-2 rounded-ctl border border-line bg-paper focus-within:border-navy-600">
          <span className="ms-3 text-muted"><Icon name="search" className="h-[17px] w-[17px]" /></span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t(tab.search)} aria-label={t(tab.search)}
            className="min-w-0 flex-1 bg-transparent py-2.5 text-sm outline-none focus:outline-none focus-visible:outline-none" />
          <span className="me-2 hidden whitespace-nowrap rounded-full bg-paper-2 px-2.5 py-1 text-xs font-semibold text-muted md:inline">{shown.length} {t("countOf")} {total}</span>
        </div>
        {kind === "transformer" && (
          <div className="hidden flex-wrap gap-1.5 md:flex">
            {[{ id: null as number | null, value: t("allFeeders") }, ...feeders.filter((f) => f.transformers > 0)].map((f) => (
              <button key={f.id ?? "all"} onClick={() => setFeederChip(f.id)} aria-pressed={feederChip === f.id}
                className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-[13px] ${feederChip === f.id ? "border-[#9fd8cf] bg-[#e2f4f1] font-semibold text-[#0f6c64]" : "border-line bg-paper"}`}>
                <bdi>{f.value}</bdi>
              </button>
            ))}
          </div>
        )}
      </div>

      {failed ? (
        <p className="rounded-card border border-[#f0c4b8] bg-[#fbe9e3] p-4 text-sm text-[#a4402c]">{t("saveFailed")}</p>
      ) : !items ? (
        <p className="p-4 text-sm text-muted">{t("loading")}</p>
      ) : shown.length === 0 ? (
        <p className="rounded-card border border-line bg-paper p-6 text-center text-sm text-muted">{t("noResults")}</p>
      ) : (
        <>
          {/* Computer */}
          <div className="hidden md:block">
            {kind === "team" ? (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3.5">
                {shown.map((i) => (
                  <button key={i.id} onClick={() => setEdit(i)} aria-label={`${t("edit")}: ${i.value}`}
                    className="transition-soft flex flex-col overflow-hidden rounded-card border border-line bg-paper text-start shadow-card hover:-translate-y-[3px] hover:shadow-lift">
                    <span className={`flex h-[70px] items-start justify-between px-4 pt-3.5 ${i.active ? "bg-gradient-to-br from-[#e7f0fa] to-[#f5f9fd]" : "bg-gradient-to-br from-[#eef0f3] to-[#f7f8fa]"}`}>
                      <span className={`grid h-11 w-11 place-items-center rounded-[14px] bg-white ${i.active ? "text-[#2563a8]" : "text-muted"}`}><Icon name="teams" className="h-[22px] w-[22px]" /></span>
                      <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-white/80 text-muted"><Icon name="pencil" className="h-[15px] w-[15px]" /></span>
                    </span>
                    <span className="flex flex-col gap-2 px-4 pb-4 pt-2">
                      <b className={`text-[17px] ${i.active ? "" : "text-muted"}`}><bdi>{i.value}</bdi></b>
                      <span className="text-[13px] text-muted">{countText(lang, i.people, "people")}</span>
                      <span className="flex flex-wrap gap-1.5">
                        <span className="rounded-full bg-paper-2 px-2.5 py-[3px] text-xs font-semibold text-muted">{countText(lang, i.installations, "installs")}</span>
                        {!i.active && <HiddenPill />}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="overflow-hidden rounded-card border border-line bg-paper shadow-card">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="bg-paper-2 text-[12.5px] text-muted">
                      <th className="px-4 py-2.5 text-start font-semibold">{t("colName")}</th>
                      <th className="px-3 py-2.5 text-start font-semibold">{t(kind === "feeder" ? "colTrs" : "colFeeder")}</th>
                      <th className="px-3 py-2.5 text-start font-semibold">{t("colInstalls")}</th>
                      <th className="px-3 py-2.5 text-start font-semibold">{t("colStatus")}</th>
                      <th className="w-[60px]" />
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((i) => (
                      <tr key={i.id} className="border-t border-line">
                        <td className="px-4 py-2.5"><div className="flex items-center gap-2.5"><Tile i={i} size={36} /><b className={`font-semibold ${i.active ? "" : "text-muted"}`}><bdi>{i.value}</bdi></b></div></td>
                        <td className="px-3 py-2.5">
                          <span className="whitespace-nowrap rounded-full bg-[#e2f4f1] px-2.5 py-[3px] text-xs font-semibold text-[#0f6c64]">
                            {kind === "feeder" ? countText(lang, i.transformers, "trs") : <bdi>{feederName(i.feeder_id)}</bdi>}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-[13px] text-muted">{countText(lang, i.installations, "installs")}</td>
                        <td className="px-3 py-2.5">{i.active ? <span className="rounded-full bg-[#e5f3ea] px-2.5 py-[3px] text-xs font-semibold text-[#2c8650]">{t("shown")}</span> : <HiddenPill />}</td>
                        <td className="px-3 py-2.5 text-end">
                          <button onClick={() => setEdit(i)} aria-label={`${t("edit")}: ${i.value}`} className="grid h-[34px] w-[34px] place-items-center rounded-[10px] border border-line text-muted hover:border-navy-600 hover:text-navy">
                            <Icon name="pencil" className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Phone: grouped lists */}
          <div className="md:hidden">
            {kind === "transformer" ? (
              <>
                {feeders.map((f) => {
                  const rows = shown.filter((i) => i.feeder_id === f.id);
                  return <Group key={f.id} title={<bdi>{f.value}</bdi>} count={countText(lang, rows.length, "trs")} rows={rows} />;
                })}
                <Group title={t("noFeeder")} rows={shown.filter((i) => !i.feeder_id || !feeders.some((f) => f.id === i.feeder_id))} />
              </>
            ) : (
              <>
                <Group title={t(tab.label)} rows={shown.filter((i) => i.active)} />
                <Group title={t("hiddenGroup")} rows={shown.filter((i) => !i.active)} />
              </>
            )}
          </div>
        </>
      )}

      {edit && (
        <EditItem key={edit === "new" ? "new" : edit.id} kind={kind} item={edit === "new" ? null : edit} feeders={feeders}
          onClose={() => setEdit(null)}
          onDone={(m) => { setEdit(null); setToast(m); void load(); }} />
      )}
      <PlanAmounts onSaved={setToast} />
      <Toast text={toast} onDone={() => setToast(null)} />
    </div>
  );
}
