import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { deletePreview, type DeletePreview, type DeleteWarning } from "@/data/review";

// Before erasing: what goes with the meter(s) and what the user should know. Warnings only, nothing is blocked
// (Dara 2026-12-20: "give the user a warning not to block it just a warning so he knows what he is doing").
const WARN: Record<DeleteWarning, StringKey> = {
  hexing_live: "rvWarn_hexing_live", hexing_result: "rvWarn_hexing_result", open_repair: "rvWarn_open_repair", stock: "rvWarn_stock",
};

export function DeleteWarnings({ ids, skipPayments = false }: { ids: string[]; skipPayments?: boolean }) {
  const { t, lang } = useLanguage();
  const [rows, setRows] = useState<DeletePreview[] | null>(null);
  const key = ids.join(",");
  useEffect(() => {
    let live = true;
    deletePreview(key.split(",")).then((r) => { if (live) setRows(r); }).catch(() => { if (live) setRows([]); });
    return () => { live = false; };
  }, [key]);
  if (!rows) return <p className="m-0 text-[12.5px] text-muted">{t("rvDelChecking")}</p>;

  const sum = (k: "payments" | "tickets" | "issues" | "checks") => rows.reduce((a, r) => a + r[k], 0);
  const parts = ([["payments", "rvDelPays"], ["tickets", "rvDelTickets"], ["issues", "rvDelIssues"], ["checks", "rvDelChecks"]] as const)
    .filter(([k]) => !(skipPayments && k === "payments") && sum(k) > 0).map(([k, l]) => t(l).replace("{n}", String(sum(k))));
  // Each warning once, with the meters it concerns when there are several.
  const warns = (Object.keys(WARN) as DeleteWarning[]).map((w) => [w, rows.filter((r) => r.warnings.includes(w)).map((r) => r.task_id)] as const).filter(([, c]) => c.length);
  const sep = lang === "ar" ? "، " : ", ";
  if (!parts.length && !warns.length) return null;
  return (
    <div className="flex flex-col gap-2">
      {parts.length > 0 && <p className="m-0 flex items-start gap-2 rounded-ctl bg-[#fdf6ea] px-3 py-2.5 text-[13px] font-semibold text-[#8a5f13]"><Icon name="alert" className="mt-0.5 h-4 w-4 flex-none" />{t("rvDelAlso").replace("{x}", parts.join(sep))}</p>}
      {warns.map(([w, codes]) => (
        <p key={w} className="m-0 flex items-start gap-2 rounded-ctl bg-[#fdf6ea] px-3 py-2.5 text-[13px] text-[#8a5f13]"><Icon name="alert" className="mt-0.5 h-4 w-4 flex-none" />
          <span>{t(WARN[w])}{rows.length > 1 && <small className="mt-0.5 block font-semibold"><bdi>{codes.slice(0, 12).join(sep)}{codes.length > 12 ? " …" : ""}</bdi></small>}</span></p>
      ))}
    </div>
  );
}
