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
/** The mark of an encroachment customer's record (no account number; the payments are not shown here). */
export function EncPill() {
  const { t } = useLanguage();
  return <span className="whitespace-nowrap rounded-full bg-[#fbf1de] px-2 py-0.5 text-[11.5px] font-semibold text-[#8a5f13]">{t("mtEncroach")}</span>;
}

export function StatePill({ state }: { state: RowState }) {
  const { t } = useLanguage();
  const [k, cls] = ST[state];
  return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${cls}`}>{t(k)}</span>;
}

/** A number with every digit in a box of the same width, so numbers in a column line up (as in the mini form). */
export function EqNum({ v }: { v: string | number | null | undefined }) {
  if (v === null || v === undefined || v === "") return <>—</>;
  return <bdi dir="ltr">{[...String(v)].map((c, i) => (/\d/.test(c) ? <i key={i} className="inline-block w-[.63em] text-center not-italic">{c}</i> : c))}</bdi>;
}
