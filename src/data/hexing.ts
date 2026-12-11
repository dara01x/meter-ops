import { supabase, readAll } from "./supabase";
import { makeXlsx, type Cell } from "@/lib/xlsx";
import { fmtDateTime } from "@/lib/dates";

// The HEXING file (phase 21). The database decides which meters are ready and keeps a copy of every file
// (migration 20261211230000_hexing_export); the app only lists, asks it to make or cancel a file, and writes the Excel.

export type ReadyMeter = {
  id: string; task_id: string; customer_name: string | null; customer_account: string; new_serial: string; team: string;
  meter_type: string; reviewed_at: string | null; changed_from: string | null;
};
export type FileStatus = "waiting" | "cancelled" | "done";
export type HexFile = {
  id: string; code: string; made_at: string; made_by: string | null; meter_count: number; status: FileStatus;
  cancelled_by: string | null; cancelled_at: string | null; cancel_reason: string | null; changed: number;
};
export type MeterState = "same" | "changed" | "not_accepted";
export type FileMeter = { installation_id: string; team: string; row: Record<string, string | number | null>; state: MeterState };
export type FileDetail = Omit<HexFile, "changed"> & { meters: FileMeter[] };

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
