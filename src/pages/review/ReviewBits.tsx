import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import type { RowState } from "./reviewModel";

const ST: Record<RowState, [StringKey, string]> = {
  pending: ["rvStPending", "bg-[#e7f0fa] text-[#2563a8]"],
  again: ["rvStAgain", "bg-[#f0e9fb] text-[#6b3fb0]"],
  returned: ["rvStReturned", "bg-[#fbe9e7] text-bad"],
  approved: ["rvStApproved", "bg-[#e5f3ea] text-ok"],
};

/** The state of a record in review: waiting, sent again, returned, accepted. */
export function StatePill({ state }: { state: RowState }) {
  const { t } = useLanguage();
  const [k, cls] = ST[state];
  return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${cls}`}>{t(k)}</span>;
}
