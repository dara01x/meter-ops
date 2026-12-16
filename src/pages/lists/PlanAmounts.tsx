import { useEffect, useState } from "react";
import { useLanguage } from "@/i18n/LanguageContext";
import type { StringKey } from "@/i18n/strings";
import { digits, listPlans } from "@/data/install";
import { setPlanAmount } from "@/data/payments";

// Phase 31: the administrator sets the amount of each instalment of the encroachment plans (as in the mini form).
// New installations take the amount at the time they are sent; older ones keep theirs.
export function PlanAmounts({ onSaved }: { onSaved: (msg: string) => void }) {
  const { t } = useLanguage();
  const [v, setV] = useState<Record<number, string> | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  useEffect(() => { void listPlans().then((p) => setV(Object.fromEntries(Object.entries(p).map(([k, n]) => [k, n.toLocaleString("en-US")])))).catch(() => setV({})); }, []);
  const save = async (n: 1 | 2 | 3) => {
    const amount = Number(digits(v?.[n] ?? ""));
    if (!(amount >= 1000)) return setMsg(t("pyBadAmount"));
    setBusy(n); setMsg(null);
    const ok = await setPlanAmount(n, amount);
    setBusy(null);
    if (!ok) return setMsg(t("saveFailed"));
    setV((x) => ({ ...x, [n]: amount.toLocaleString("en-US") }));
    onSaved(t("pyPlanSaved"));
  };
  if (!v) return null;
  return (
    <section className="mt-6 rounded-card border border-line bg-paper p-4 shadow-card">
      <b className="block text-[15px]">{t("pyPlansT")}</b>
      <p className="mb-3 mt-1 text-[12.5px] text-muted">{t("pyPlansH")}</p>
      <div className="grid gap-3 md:grid-cols-3">
        {([1, 2, 3] as const).map((n) => (
          <label key={n} className="block">
            <span className="mb-1 block text-[12.5px] font-semibold text-muted">{t(`ifP${n}` as StringKey)}</span>
            <span className="flex gap-2">
              <input className="w-full min-w-0 rounded-ctl border border-line bg-paper px-3 py-2.5 text-sm outline-none focus:border-navy-600" inputMode="numeric" dir="ltr" value={v[n] ?? ""} onChange={(e) => { setV((x) => ({ ...x, [n]: e.target.value })); setMsg(null); }} />
              <button type="button" disabled={busy !== null} onClick={() => void save(n)} className="rounded-ctl border border-line bg-paper px-3 text-[13px] font-semibold disabled:opacity-60">{t("rvSave")}</button>
            </span>
          </label>
        ))}
      </div>
      {msg && <p className="mb-0 mt-2 text-[12.5px] text-bad" role="alert">{msg}</p>}
    </section>
  );
}
