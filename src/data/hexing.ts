import { supabase, readAll } from "./supabase";
import { makeXlsx, type Cell } from "@/lib/xlsx";
import { fmtDateTime } from "@/lib/dates";

// The HEXING file (phase 21) and HEXING's result (phase 22). The database decides which meters are ready, keeps a copy
// of every file and every result uploaded (migrations 20261211230000_hexing_export, 20261212090000_hexing_result);
// the app only lists, asks it to make, cancel, save or undo, writes the Excel and reads HEXING's result file.

export type ReadyMeter = {
  id: string; task_id: string; customer_name: string | null; customer_account: string; new_serial: string; team: string;
  meter_type: string; reviewed_at: string | null; changed_from: string | null;
  refused_from: string | null; refused_msg: string | null; // HEXING refused it in that file (phase 22)
};
export type FileStatus = "waiting" | "cancelled" | "done";
export type HexFile = {
  id: string; code: string; made_at: string; made_by: string | null; meter_count: number; status: FileStatus;
  cancelled_by: string | null; cancelled_at: string | null; cancel_reason: string | null; changed: number;
  registered: number; refused: number;
};
export type MeterState = "same" | "changed" | "not_accepted";
export type MeterResult = "registered" | "refused";
export type FileMeter = {
  installation_id: string; team: string; row: Record<string, string | number | null>; state: MeterState;
  result: MeterResult | null; message: string | null;
};
export type ImportRow = {
  id: string; file_name: string; made_by: string | null; made_at: string; row_count: number; registered: number; refused: number;
  undone_by: string | null; undone_at: string | null; undo_reason: string | null;
};
export type FileDetail = Omit<HexFile, "changed" | "registered" | "refused"> & { meters: FileMeter[]; imports: ImportRow[] };
export type ResultPreview = {
  rows: number; registered: number; refused: number; same: number; ignored: number;
  files: { code: string; answered: number; total: number }[];
  reasons: { message: string; n: number }[];
  not_found: string[];
};

/** The Excel columns: the key in the stored row → HEXING's heading. Change here when HEXING's template arrives. */
export const HEXING_COLUMNS: [string, string][] = [
  ["meter_no", "Meter No."], ["meter_type", "Meter Type"], ["account_no", "Account No."], ["customer_name", "Customer Name"],
  ["area", "Area"], ["feeder", "Feeder"], ["transformer", "Transformer"], ["latitude", "Latitude"], ["longitude", "Longitude"],
  ["install_date", "Install Date"], ["installation_no", "Installation No."], ["old_meter_no", "Old Meter No."],
  ["old_reading", "Old Reading"], ["new_reading", "New Reading"],
];
const TYPE_EN: Record<string, string> = { single_phase: "Single", three_phase: "Three", ct: "CT" };

export async function listReady(): Promise<ReadyMeter[]> {
  return readAll<ReadyMeter>((a, b) => supabase.rpc("hexing_ready").range(a, b) as never);
}

// Meters left out of HEXING by the control room (client edit 2026-12-20, migration 20261220100000_hexing_leave_out).
export type LeftOutMeter = {
  id: string; installation_id: string; task_id: string; customer_name: string | null; customer_account: string; new_serial: string;
  team: string; meter_type: string; status: string; reason: string; left_by: string | null; left_at: string;
};
export async function listLeftOut(): Promise<LeftOutMeter[]> {
  // An empty list if the server cannot answer, so the rest of the page still opens.
  try { return await readAll<LeftOutMeter>((a, b) => supabase.rpc("hexing_left_out_list").range(a, b) as never); } catch { return []; }
}
/** Leave meters out of HEXING with a reason; the server refuses any that are not in Ready now. */
export async function leaveOut(ids: string[], reason: string): Promise<number> {
  const { data, error } = await supabase.rpc("hexing_leave_out", { p_ids: ids, p_reason: reason.trim() });
  if (error) throw new Error(error.message);
  return data as number;
}
export async function bringBack(id: string): Promise<void> {
  const { error } = await supabase.rpc("hexing_bring_back", { p_id: id });
  if (error) throw new Error(error.message);
}

export async function listFiles(): Promise<HexFile[]> {
  return readAll<HexFile>((a, b) => supabase.rpc("hexing_files_list").range(a, b) as never);
}

export async function getFile(id: string): Promise<FileDetail> {
  const { data, error } = await supabase.rpc("hexing_file", { p_id: id });
  if (error) throw new Error(error.message);
  return data as FileDetail;
}

/** Make a file. The same client id twice gives back the same file (a double click or a retry makes one). */
export async function makeFile(ids: string[], client: string): Promise<FileDetail> {
  const { data, error } = await supabase.rpc("make_hexing_file", { p_ids: ids, p_client: client });
  if (error) throw new Error(error.message);
  return data as FileDetail;
}

export async function cancelFile(id: string, reason: string): Promise<FileDetail> {
  const { data, error } = await supabase.rpc("cancel_hexing_file", { p_id: id, p_reason: reason.trim() });
  if (error) throw new Error(error.message);
  return data as FileDetail;
}

/** What a result file would save (nothing is saved). rows = [{m, ok, msg, raw}] read in the browser. */
export async function previewResult(rows: unknown[]): Promise<ResultPreview> {
  const { data, error } = await supabase.rpc("preview_hexing_result", { p_rows: rows });
  if (error) throw new Error(error.message);
  return data as ResultPreview;
}

/** Save it. The same client id twice gives back the same upload. */
export async function saveResult(fileName: string, client: string, columns: unknown, rows: unknown[]): Promise<ImportRow> {
  const { data, error } = await supabase.rpc("save_hexing_result", { p_file_name: fileName, p_client: client, p_columns: columns, p_rows: rows });
  if (error) throw new Error(error.message);
  return data as ImportRow;
}

export async function undoResult(id: string, reason: string): Promise<ImportRow> {
  const { data, error } = await supabase.rpc("undo_hexing_result", { p_id: id, p_reason: reason.trim() });
  if (error) throw new Error(error.message);
  return data as ImportRow;
}

/** The column choice of the last upload, offered again. */
export async function lastColumns(): Promise<unknown> {
  const { data } = await supabase.from("hexing_imports").select("columns").order("made_at", { ascending: false }).limit(1);
  return data?.[0]?.columns ?? null;
}

/** HEXING-HX-0003-2026-12-12.xlsx (the day it was made, Iraq time). */
export function fileName(f: { code: string; made_at: string }): string {
  const d = fmtDateTime(f.made_at); // dd/mm/yyyy hh:mm
  const [dd, mm, yyyy] = d.slice(0, 10).split("/");
  return `HEXING-${f.code}-${yyyy}-${mm}-${dd}.xlsx`;
}

/** The rows of the Excel sheet, exactly as stored when the file was made. */
export function sheetRows(f: FileDetail): Cell[][] {
  const rows = [...f.meters].sort((a, b) => String(a.row.installation_no ?? "").localeCompare(String(b.row.installation_no ?? "")));
  return [
    HEXING_COLUMNS.map(([, h]) => h),
    ...rows.map((m) => HEXING_COLUMNS.map(([k]) => {
      const v = m.row[k];
      return k === "meter_type" && typeof v === "string" ? TYPE_EN[v] ?? v : v;
    })),
  ];
}

export function fileXlsx(f: FileDetail, madeBy: string): Blob {
  return makeXlsx([
    { name: "Meters", rows: sheetRows(f) },
    { name: "About", rows: [["Field", "Value"], ["File", f.code], ["Made at (Iraq time)", fmtDateTime(f.made_at)], ["Made by", madeBy], ["Meters", f.meter_count], ["Made with", "Meter Ops"]] },
  ]);
}
