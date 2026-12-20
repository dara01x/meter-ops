import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSavedState } from "@/lib/useSavedState";
import { Icon } from "@/components/ui/Icon";
import { usePerson } from "@/app/session";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { fmtDateTime } from "@/lib/dates";
import { saveFile } from "@/lib/xlsx";
import { readSheet } from "@/lib/readSheet";
import { personNames } from "@/data/lists";
import { bringBack, fileName, fileXlsx, getFile, lastColumns, listFiles, listLeftOut, listReady, makeFile, type FileDetail, type HexFile, type ImportRow, type LeftOutMeter, type ReadyMeter, type ResultPreview } from "@/data/hexing";
import { Toast } from "@/pages/users/Toast";
import { MakeDialog } from "./MakeDialog";
import { LeaveOutDialog } from "./LeaveOutDialog";
import { UploadDialog } from "./UploadDialog";
import { FilePanel, FileStatusPill } from "./FilePanel";
import { readyShown, type ReadyFilters } from "./hexingModel";

const RANGES: [ReadyFilters["range"], StringKey][] = [["7d", "rvRange7"], ["30d", "rvRange30"], ["all", "rvRangeAll"]];
const TYPES: [string, StringKey][] = [["single_phase", "ifSingle"], ["three_phase", "ifThree"], ["ct", "ifCt"]];
const TYPE_SHORT: Record<string, StringKey> = { single_phase: "ifSingle", three_phase: "ifThree", ct: "ifCt" };

const useWide = () => {
  const [wide, setWide] = useState(() => window.matchMedia("(min-width: 768px)").matches);
  useEffect(() => {
    const m = window.matchMedia("(min-width: 768px)"), f = () => setWide(m.matches);
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return wide;
};

// The HEXING file (phase 21): the control room picks accepted meters that are ready, makes a numbered Excel file
// (HX-0001…) to upload to HEXING, and keeps every file: download it again, or cancel it with a reason.
// HEXING's result (phase 22): upload the result file HEXING gives back; refused meters come back to "Ready".
// Client edit 2026-12-20: ticked meters can be left out of HEXING with a reason (tab "Left out", bring back).
export function HexingPage() {
  const { t } = useLanguage();
  const me = usePerson();
  const canAct = me.role === "control" || me.role === "admin";
  const wide = useWide();
  const [tab, setTab] = useSavedState<"ready" | "files" | "left">("hexing-tab", "ready");
  const [ready, setReady] = useState<ReadyMeter[] | null>(null);
  const [files, setFiles] = useState<HexFile[] | null>(null);
  const [left, setLeft] = useState<LeftOutMeter[]>([]);
  const [leaving, setLeaving] = useState(false);
  const [backing, setBacking] = useState<string | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState(false);
  const [f, setF] = useSavedState<ReadyFilters>("hexing", { range: "all", team: "", type: "", q: "" });
  const [off, setOff] = useState<Set<string>>(new Set()); // ticked off (all are ticked at the start)
  const [making, setMaking] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [upload, setUpload] = useState<{ name: string; table: string[][]; remembered: unknown } | null>(null);
  const pick = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const [r, fl, lo] = await Promise.all([canAct ? listReady() : Promise.resolve([]), listFiles(), canAct ? listLeftOut() : Promise.resolve([])]);
      setReady(r); setFiles(fl); setLeft(lo); setFailed(false);
      const ids = [...fl.flatMap((x) => [x.made_by, x.cancelled_by]), ...lo.map((x) => x.left_by)].filter((x): x is string => !!x);
      if (ids.length) setNames(await personNames(ids));
      return fl;
    } catch { setFailed(true); return null; }
  }, [canAct]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState === "visible" && !making && !upload && !leaving) void load(); }, 60_000);
    return () => clearInterval(id);
  }, [load, making, upload, leaving]);

  const teams = useMemo(() => [...new Set((ready ?? []).map((r) => r.team))].sort(), [ready]);
  const shown = useMemo(() => readyShown(ready ?? [], f), [ready, f]);
  const picked = useMemo(() => shown.filter((r) => !off.has(r.id)), [shown, off]);
  const allOn = shown.length > 0 && picked.length === shown.length;
  const toggle = (id: string) => setOff((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const toggleAll = () => setOff(allOn ? new Set(shown.map((r) => r.id)) : new Set());
  const up = <K extends keyof ReadyFilters>(k: K, v: ReadyFilters[K]) => setF((x) => ({ ...x, [k]: v }));

  const download = (d: FileDetail) => saveFile(fileXlsx(d, (d.made_by && (names[d.made_by] ?? (d.made_by === me.id ? me.name : null))) || "—"), fileName(d));
  const made = (d: FileDetail) => {
    setMaking(false); setOff(new Set());
    download(d);
    setToast(t("hxMadeToast").replace("{c}", d.code).replace("{n}", String(d.meter_count)));
    setTab("files"); setOpen(d.id);
    void load();
  };
  // HEXING's result: read the file here (only the results go to the server), then the dialog.
  const chosen = async (file: File | undefined) => {
    if (pick.current) pick.current.value = "";
    if (!file) return;
    try {
      const [table, remembered] = await Promise.all([readSheet(file), lastColumns().catch(() => null)]);
      if (table.length < 2) return setToast(t("hxUpEmpty"));
      setUpload({ name: file.name, table, remembered });
    } catch (e) { setToast(t(e instanceof Error && e.message === "old-xls" ? "hxUpOldXls" : "hxUpReadFailed")); }
  };
  const saved = async (imp: ImportRow, p: ResultPreview) => {
    setUpload(null);
    setToast(t("hxUpSavedToast").replace("{r}", String(imp.registered)).replace("{b}", String(imp.refused)));
    const fl = await load();
    setTab("files");
    const first = fl?.find((x) => x.code === p.files[0]?.code);
    if (first) setOpen(first.id);
  };
  const leftDone = (n: number) => { setLeaving(false); setOff(new Set()); setToast(t("hxLeftToast").replace("{n}", String(n))); void load(); };
  const back = async (x: LeftOutMeter) => {
    setBacking(x.id);
    try { await bringBack(x.id); setToast(t("hxBackToast").replace("{c}", x.task_id)); }
    catch (e) { setToast(e instanceof Error && /not left out/i.test(e.message) ? t("hxStale") : t("hxLoadFailed")); }
    finally { setBacking(null); void load(); }
  };
  const againFile = async (id: string) => { try { download(await getFile(id)); } catch { setToast(t("hxLoadFailed")); } };

  const select = "h-10 rounded-ctl border border-line bg-paper px-3 text-[13.5px] outline-none";
  const tabs = (
    <div className="mb-3 flex flex-wrap gap-1.5" role="tablist">
      {canAct && (
        <button role="tab" aria-selected={tab === "ready"} onClick={() => setTab("ready")}
          className={`flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13px] ${tab === "ready" ? "border-navy bg-navy font-semibold text-white" : "border-line bg-paper text-muted"}`}>
          {t("hxTabReady")}<b className={`rounded-full px-2 text-xs ${tab === "ready" ? "bg-gold text-navy" : "bg-paper-2 text-ink"}`}>{ready?.length ?? 0}</b>
        </button>
      )}
      <button role="tab" aria-selected={tab === "files"} onClick={() => setTab("files")}
        className={`flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13px] ${tab === "files" ? "border-navy bg-navy font-semibold text-white" : "border-line bg-paper text-muted"}`}>
        {t("hxTabFiles")}<b className={`rounded-full px-2 text-xs ${tab === "files" ? "bg-gold text-navy" : "bg-paper-2 text-ink"}`}>{files?.length ?? 0}</b>
      </button>
      {canAct && (
        <button role="tab" aria-selected={tab === "left"} onClick={() => setTab("left")}
          className={`flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13px] ${tab === "left" ? "border-navy bg-navy font-semibold text-white" : "border-line bg-paper text-muted"}`}>
          {t("hxTabLeftOut")}<b className={`rounded-full px-2 text-xs ${tab === "left" ? "bg-gold text-navy" : "bg-paper-2 text-ink"}`}>{left.length}</b>
        </button>
      )}
      {canAct && (
        <>
          <span className="flex-1" />
          <button type="button" onClick={() => pick.current?.click()}
            className="inline-flex items-center gap-2 rounded-ctl border-[1.5px] border-navy bg-paper px-3.5 py-1.5 text-[13px] font-semibold text-navy">
            <Icon name="upload" className="h-4 w-4" />{t("hxUpload")}
          </button>
          <input ref={pick} type="file" hidden accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(e) => void chosen(e.target.files?.[0])} />
        </>
      )}
    </div>
  );

  const box = (on: boolean) => (
    <span className={`grid h-5 w-5 place-items-center rounded-[6px] border-[1.5px] ${on ? "border-navy bg-navy text-white" : "border-line-2 bg-paper"}`}>{on && <Icon name="check" className="h-3.5 w-3.5" />}</span>
  );
  const refusedTag = (r: ReadyMeter) => r.refused_from && (
    <span className="mt-1 inline-flex max-w-full items-center gap-1 rounded-full bg-[#fbe9e3] px-2 py-0.5 text-[11px] font-semibold text-bad">
      <Icon name="x" className="h-3 w-3 flex-none" /><span className="truncate">{t("hxRefusedTag").replace("{c}", r.refused_from)}{r.refused_msg ? `: ${r.refused_msg}` : ""}</span>
    </span>
  );
  const changedTag = (r: ReadyMeter) => r.changed_from && (
    <span className="mt-1 inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#fbf1de] px-2 py-0.5 text-[11px] font-semibold text-[#8a5f13]" title={t("hxChangedHint")}>
      <Icon name="alert" className="h-3 w-3" />{t("hxChangedFrom").replace("{c}", r.changed_from)}
    </span>
  );

  const readyView = (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <select value={f.range} onChange={(e) => up("range", e.target.value as ReadyFilters["range"])} aria-label={t("hxAccepted")} className={select}>{RANGES.map(([k, l]) => <option key={k} value={k}>{t("hxAccepted")}: {t(l)}</option>)}</select>
        <select value={f.team} onChange={(e) => up("team", e.target.value)} aria-label={t("allTeams")} className={select} dir="auto"><option value="">{t("allTeams")}</option>{teams.map((x) => <option key={x} value={x}>{x}</option>)}</select>
        <select value={f.type} onChange={(e) => up("type", e.target.value)} aria-label={t("rvAllTypes")} className={select}><option value="">{t("rvAllTypes")}</option>{TYPES.map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}</select>
        <div className="flex h-10 min-w-[200px] flex-1 items-center gap-2 rounded-ctl border border-line bg-paper focus-within:border-navy-600 md:max-w-[340px]">
          <span className="ms-3 text-muted"><Icon name="search" className="h-4 w-4" /></span>
          <input value={f.q} onChange={(e) => up("q", e.target.value)} placeholder={t("rvSearch")} aria-label={t("rvSearch")} className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none" />
        </div>
      </div>
      {!shown.length ? (
        <p className="rounded-card border border-line bg-paper p-6 text-center text-sm text-muted">{ready?.length ? t("rvEmpty") : t("hxReadyEmpty")}</p>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-tile border border-line bg-paper md:block">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="bg-paper-2 text-xs text-muted">
                  <th className="w-10 px-3 py-2.5"><button type="button" onClick={toggleAll} aria-pressed={allOn} aria-label={t("hxSelectAll")}>{box(allOn)}</button></th>
                  {(["rvColNo", "rvColCustomer", "hxColMeter", "colTeam", "rvColType", "hxColAccepted"] as StringKey[]).map((k) => <th key={k} className="px-3 py-2.5 text-start font-semibold">{t(k)}</th>)}
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id} onClick={() => toggle(r.id)} className="cursor-pointer border-t border-line hover:bg-paper-2">
                    <td className="px-3 py-2.5"><span role="checkbox" aria-checked={!off.has(r.id)} aria-label={r.task_id}>{box(!off.has(r.id))}</span></td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-semibold"><bdi>{r.task_id}</bdi></td>
                    <td className="max-w-[240px] px-3 py-2.5"><b className="block truncate font-semibold"><bdi>{r.customer_name || "—"}</bdi></b><small className="block text-[11.5px] text-muted"><bdi dir="ltr">{r.customer_account}</bdi></small></td>
                    <td className="max-w-[320px] px-3 py-2.5 tabular-nums"><bdi dir="ltr">{r.new_serial}</bdi><span className="block">{changedTag(r)}</span><span className="block">{refusedTag(r)}</span></td>
                    <td className="whitespace-nowrap px-3 py-2.5"><bdi>{r.team}</bdi></td>
                    <td className="whitespace-nowrap px-3 py-2.5">{TYPE_SHORT[r.meter_type] ? t(TYPE_SHORT[r.meter_type]) : r.meter_type}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-muted"><bdi>{r.reviewed_at ? fmtDateTime(r.reviewed_at).slice(0, 10) : "—"}</bdi></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col gap-2 md:hidden">
            <button type="button" onClick={toggleAll} className="flex items-center gap-2 self-start text-[13px] font-semibold">{box(allOn)}{t("hxSelectAll")}</button>
            {shown.map((r) => (
              <button key={r.id} type="button" onClick={() => toggle(r.id)} className="flex items-start gap-3 rounded-tile border border-line bg-paper p-3 text-start shadow-card">
                {box(!off.has(r.id))}
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-[14.5px]"><bdi>{r.customer_name || r.customer_account}</bdi></b>
                  <span className="block text-[12px] text-muted"><bdi>{r.task_id}</bdi> · <bdi>{r.team}</bdi> · <bdi dir="ltr">{r.new_serial}</bdi></span>
                  {changedTag(r)}
                  {refusedTag(r) && <span className="block">{refusedTag(r)}</span>}
                </span>
              </button>
            ))}
          </div>
          <div className="sticky bottom-0 z-10 mt-3 flex flex-wrap items-center gap-3 border-t border-line bg-paper-2/95 py-3 backdrop-blur max-md:bottom-[72px]">
            <span className="flex items-center gap-2 text-[13.5px] font-semibold text-navy">{box(picked.length > 0)}{t("hxSelected").replace("{n}", String(picked.length))}</span>
            <span className="flex-1" />
            <button type="button" disabled={!picked.length} onClick={() => setLeaving(true)}
              className="inline-flex items-center gap-2 rounded-ctl border-[1.5px] border-[#e9a39b] bg-paper px-4 py-2.5 text-sm font-semibold text-bad disabled:opacity-50">
              <Icon name="x" className="h-4 w-4" />{t("hxLeaveOut").replace("{n}", String(picked.length))}
            </button>
            <button type="button" disabled={!picked.length} onClick={() => setMaking(true)}
              className="inline-flex items-center gap-2 rounded-ctl bg-gold px-5 py-2.5 text-sm font-semibold text-navy disabled:opacity-50">
              <Icon name="hexing" className="h-[18px] w-[18px]" />{t("hxMake").replace("{n}", String(picked.length))}
            </button>
          </div>
        </>
      )}
    </>
  );

  const backBtn = (x: LeftOutMeter) => (
    <button type="button" disabled={backing === x.id} onClick={() => void back(x)}
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-ctl border-[1.5px] border-navy bg-paper px-3 py-1.5 text-[12.5px] font-semibold text-navy disabled:opacity-50">
      <Icon name="undo" className="h-4 w-4" />{t("hxBringBack")}
    </button>
  );
  const leftView = !left.length ? (
    <p className="rounded-card border border-line bg-paper p-6 text-center text-sm text-muted">{t("hxLeftEmpty")}</p>
  ) : (
    <>
      <div className="hidden overflow-hidden rounded-tile border border-line bg-paper md:block">
        <table className="w-full border-collapse text-[13px]">
          <thead><tr className="bg-paper-2 text-xs text-muted">{(["rvColNo", "rvColCustomer", "hxColMeter", "colTeam", "hxColReason", "hxColLeftOut"] as StringKey[]).map((k) => <th key={k} className="px-3 py-2.5 text-start font-semibold">{t(k)}</th>)}<th /></tr></thead>
          <tbody>
            {left.map((x) => (
              <tr key={x.id} className="border-t border-line">
                <td className="whitespace-nowrap px-3 py-2.5 font-semibold"><bdi>{x.task_id}</bdi></td>
                <td className="max-w-[220px] px-3 py-2.5"><b className="block truncate font-semibold"><bdi>{x.customer_name || "—"}</bdi></b><small className="block text-[11.5px] text-muted"><bdi dir="ltr">{x.customer_account}</bdi></small></td>
                <td className="px-3 py-2.5 tabular-nums"><bdi dir="ltr">{x.new_serial}</bdi></td>
                <td className="whitespace-nowrap px-3 py-2.5"><bdi>{x.team}</bdi></td>
                <td className="max-w-[260px] px-3 py-2.5"><bdi>{x.reason}</bdi></td>
                <td className="whitespace-nowrap px-3 py-2.5 text-[12.5px] text-muted"><bdi>{(x.left_by && names[x.left_by]) || "—"}</bdi><small className="block"><bdi>{fmtDateTime(x.left_at)}</bdi></small></td>
                <td className="px-3 py-2.5 text-end">{backBtn(x)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-col gap-2 md:hidden">
        {left.map((x) => (
          <div key={x.id} className="rounded-tile border border-line bg-paper p-3 shadow-card">
            <b className="block truncate text-[14.5px]"><bdi>{x.customer_name || x.customer_account}</bdi></b>
            <span className="block text-[12px] text-muted"><bdi>{x.task_id}</bdi> · <bdi>{x.team}</bdi> · <bdi dir="ltr">{x.new_serial}</bdi></span>
            <span className="mt-1 block text-[13px]"><bdi>{x.reason}</bdi></span>
            <span className="mt-0.5 block text-[12px] text-muted"><bdi>{(x.left_by && names[x.left_by]) || "—"}</bdi> · <bdi>{fmtDateTime(x.left_at)}</bdi></span>
            <div className="mt-2">{backBtn(x)}</div>
          </div>
        ))}
      </div>
    </>
  );

  const openFile = files?.find((x) => x.id === open) ?? null;
  const filesView = !files?.length ? (
    <p className="rounded-card border border-line bg-paper p-6 text-center text-sm text-muted">{t("hxFilesEmpty")}</p>
  ) : (
    <div className={openFile && wide ? "grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_380px]" : ""}>
      <div className="min-w-0">
        <div className="hidden overflow-hidden rounded-tile border border-line bg-paper md:block">
          <table className="w-full border-collapse text-[13px]">
            <thead><tr className="bg-paper-2 text-xs text-muted">{(["hxColFile", "hxColMade", "hxColBy", "hxColMeters", "colStatus", "hxColResult"] as StringKey[]).map((k) => <th key={k} className="px-3 py-2.5 text-start font-semibold">{t(k)}</th>)}</tr></thead>
            <tbody>
              {files.map((x) => (
                <tr key={x.id} onClick={() => setOpen(x.id)} aria-selected={x.id === open}
                  className={`cursor-pointer border-t border-line ${x.id === open ? "bg-gold-50 shadow-[inset_3px_0_0_#d49836] rtl:shadow-[inset_-3px_0_0_#d49836]" : "hover:bg-paper-2"}`}>
                  <td className="whitespace-nowrap px-3 py-2.5 font-semibold"><bdi>{x.code}</bdi></td>
                  <td className="whitespace-nowrap px-3 py-2.5"><bdi>{fmtDateTime(x.made_at)}</bdi></td>
                  <td className="px-3 py-2.5"><bdi>{(x.made_by && names[x.made_by]) || "—"}</bdi></td>
                  <td className="px-3 py-2.5">{x.meter_count}</td>
                  <td className="px-3 py-2.5"><FileStatusPill status={x.status} partial={x.registered + x.refused > 0} />
                    {x.status === "cancelled" && x.cancel_reason && <small className="mt-0.5 block max-w-[260px] truncate text-[11.5px] text-muted"><bdi>{x.cancel_reason}</bdi></small>}
                    {x.status !== "cancelled" && x.changed > 0 && <small className="mt-0.5 block text-[11.5px] font-semibold text-[#8a5f13]">{t("hxChangedN").replace("{n}", String(x.changed))}</small>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-[12.5px]">{x.registered + x.refused > 0 ? <>
                    <b className="text-ok">{x.registered}</b> {t("hxUpRegistered")} · <b className="text-bad">{x.refused}</b> {t("hxUpRefused")}</> : <span className="text-muted">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-col gap-2 md:hidden">
          {files.map((x) => (
            <button key={x.id} type="button" onClick={() => setOpen(x.id)} className="rounded-tile border border-line bg-paper p-3 text-start shadow-card">
              <span className="flex items-center justify-between gap-2"><b className="text-[15px]"><bdi>{x.code}</bdi></b><FileStatusPill status={x.status} partial={x.registered + x.refused > 0} /></span>
              <span className="mt-0.5 block text-[12px] text-muted"><bdi>{fmtDateTime(x.made_at)}</bdi> · {t("hxMetersN").replace("{n}", String(x.meter_count))}</span>
              {x.registered + x.refused > 0 && <span className="mt-0.5 block text-[12px]">{t("hxResultN").replace("{r}", String(x.registered)).replace("{b}", String(x.refused))}</span>}
              {x.status !== "cancelled" && x.changed > 0 && <span className="mt-1 block text-[12px] font-semibold text-[#8a5f13]">{t("hxChangedN").replace("{n}", String(x.changed))}</span>}
            </button>
          ))}
        </div>
      </div>
      {openFile && (
        <div className={wide ? "sticky top-0 h-[calc(100vh-190px)] min-h-[460px]" : ""}>
          <FilePanel key={`${openFile.id}-${openFile.status}-${openFile.registered}-${openFile.refused}`} file={openFile} names={names} canAct={canAct} wide={wide}
            onClose={() => setOpen(null)} onDownload={() => void againFile(openFile.id)}
            onCancelled={(d) => { setToast(t("hxCancelledToast").replace("{c}", d.code)); void load(); }}
            onUndone={(x) => { setToast(t("hxUndoneToast").replace("{f}", x.file_name)); void load(); }} />
        </div>
      )}
    </div>
  );

  return (
    <div>
      {failed && !files ? (
        <p className="rounded-card border border-[#f0c4b8] bg-[#fbe9e3] p-4 text-sm text-[#a4402c]">{t("hxLoadFailed")}</p>
      ) : !files ? (
        <p className="p-4 text-sm text-muted">{t("loading")}</p>
      ) : (
        <>{tabs}{tab === "ready" && canAct ? readyView : tab === "left" && canAct ? leftView : filesView}</>
      )}
      {making && <MakeDialog meters={picked} onClose={() => setMaking(false)} onMade={made} onStale={() => { setMaking(false); setToast(t("hxStale")); void load(); }} make={makeFile} />}
      {leaving && <LeaveOutDialog meters={picked} onClose={() => setLeaving(false)} onDone={leftDone} onStale={() => { setLeaving(false); setToast(t("hxStale")); void load(); }} />}
      {upload && <UploadDialog name={upload.name} table={upload.table} remembered={upload.remembered} onClose={() => setUpload(null)} onSaved={(i, p) => void saved(i, p)} />}
      <Toast text={toast} onDone={() => setToast(null)} />
    </div>
  );
}
