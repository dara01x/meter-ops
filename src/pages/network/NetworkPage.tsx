import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { BrowseNetwork } from "./BrowseNetwork";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import { listLoads, listQuestions, networkCounts, type NetworkCounts, type NetworkLoad, type NetworkQuestion } from "@/data/network";

// The company's network as loaded by the development team (phase 6): what is in it, the file it came from,
// and the questions waiting on the company's engineer. Browsing and the map come in phases 7 and 8.

const fmt = (n: number) => n.toLocaleString("en-US");
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Baghdad" });

export function NetworkPage() {
  const { t } = useLanguage();
  const [sp, setSp] = useSearchParams();
  const browse = sp.get("tab") === "browse";
  return (
    <div className="mx-auto max-w-[1100px]">
      <div className="mb-3.5 inline-flex gap-[3px] rounded-[14px] bg-[#e6ebf2] p-[3px]" role="group">
        {([["overview", "nwTabOverview"], ["browse", "nwTabBrowse"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setSp(k === "browse" ? { tab: "browse" } : {})} aria-pressed={(k === "browse") === browse}
            className={`rounded-[11px] px-4 py-2 text-[13.5px] ${(k === "browse") === browse ? "bg-paper font-semibold shadow-[0_2px_6px_-2px_rgba(5,30,57,.25)]" : "text-muted"}`}>{t(l)}</button>
        ))}
      </div>
      {browse ? <BrowseNetwork /> : <Overview />}
    </div>
  );
}

function Overview() {
  const { lang, t } = useLanguage();
  const [counts, setCounts] = useState<NetworkCounts | null>(null);
  const [loads, setLoads] = useState<NetworkLoad[]>([]);
  const [qs, setQs] = useState<NetworkQuestion[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    Promise.all([networkCounts(), listLoads(), listQuestions()])
      .then(([c, l, q]) => { setCounts(c); setLoads(l); setQs(q); })
      .catch(() => setFailed(true));
  }, []);

  if (failed) return <p className="p-4 text-sm text-bad">{t("nwLoadFailed")}</p>;
  if (!counts) return <p className="p-4 text-sm text-muted">{t("loading")}</p>;
  if (!loads.length) {
    return (
      <div className="mx-auto mt-2 max-w-[560px] rounded-[22px] border border-line bg-paper px-6 py-8 text-center shadow-card">
        <span className="mx-auto mb-3 grid h-16 w-16 place-items-center rounded-[20px] bg-[#e2f4f1] text-[#0f8077]"><Icon name="network" className="h-7 w-7" /></span>
        <b className="block text-lg">{t("nwEmptyT")}</b>
        <p className="mb-0 mt-1.5 text-sm text-muted">{t("nwEmptyP")}</p>
      </div>
    );
  }
  const area = loads[0].area ?? "";
  const tiles: [IconName, string, string, string, string][] = [
    ["feeder", fmt(counts.feeders), t("nwFeeders"), t("nwFeedersSub"), "bg-[#e2f4f1] text-[#0f8077]"],
    ["transformer", fmt(counts.transformers), t("nwTransformers"), t("nwTransformersSub"), "bg-[#fbf1de] text-[#b07a1e]"],
    ["home", fmt(counts.customers), t("nwCustomers"), t("nwRegEnc").replace("{r}", fmt(counts.regular)).replace("{e}", fmt(counts.encroachment)), "bg-[#e7f0fa] text-[#2563a8]"],
    ["alert", fmt(counts.to_check), t("nwToCheck"), t("nwToCheckSub"), "bg-[#fbe9e3] text-[#a4402c]"],
  ];
  const waiting = qs.filter((q) => q.status === "waiting").length;
  return (
    <div>
      <div className="mb-3.5 flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-[13px] bg-[#e2f4f1] text-[#0f8077]"><Icon name="map" className="h-[21px] w-[21px]" /></span>
        <div><b className="block text-lg">{area}</b><span className="text-[12.5px] text-muted">{t("nwAreaSub")}</span></div>
      </div>
      <div className="mb-5 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {tiles.map(([icon, n, label, sub, tone]) => (
          <div key={label} className="flex items-center gap-3 rounded-[18px] border border-line bg-paper p-3.5 shadow-card">
            <span className={`grid h-10 w-10 flex-none place-items-center rounded-[12px] ${tone}`}><Icon name={icon} className="h-5 w-5" /></span>
            <span className="min-w-0"><b className="block text-[19px] leading-tight">{n} <small className="text-[12.5px] font-semibold text-muted">{label}</small></b><span className="text-[12px] text-muted">{sub}</span></span>
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <section>
          <div className="mb-2 flex items-baseline justify-between px-1"><b className="text-[15px]">{t("nwQuestions")}</b><span className="text-[12.5px] text-muted">{t("nwQuestionsSub").replace("{n}", String(waiting))}</span></div>
          <ol className="m-0 list-none overflow-hidden rounded-[18px] border border-line bg-paper p-0 shadow-card">
            {qs.map((q, i) => (
              <li key={q.id} className="grid grid-cols-[26px_1fr_auto] items-start gap-2.5 border-t border-line px-3.5 py-3 text-[13.5px] leading-relaxed first:border-t-0">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-[#fbf1de] text-xs font-bold text-[#8a5f13]">{i + 1}</span>
                <span>{lang === "ar" ? q.question_ar : q.question_en}{q.answer && <small className="mt-1 block text-[12.5px] text-[#2c8650]">{q.answer}</small>}</span>
                <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${q.status === "waiting" ? "bg-[#fbf1de] text-[#8a5f13]" : "bg-[#e5f3ea] text-[#2c8650]"}`}>{t(q.status === "waiting" ? "nwWaiting" : "nwAnswered")}</span>
              </li>
            ))}
          </ol>
        </section>
        <section>
          <div className="mb-2 flex items-baseline justify-between px-1"><b className="text-[15px]">{t("nwFile")}</b><span className="text-[12.5px] text-muted">{t("nwFileSub")}</span></div>
          <div className="overflow-hidden rounded-[18px] border border-line bg-paper shadow-card">
            {loads.map((l) => (
              <div key={l.id} className="flex items-center gap-3 border-t border-line px-3.5 py-3 first:border-t-0">
                <span className="grid h-9 w-9 flex-none place-items-center rounded-[11px] bg-[#e7f0fa] text-[10.5px] font-bold text-[#2563a8]">KMZ</span>
                <span className="min-w-0 flex-1"><b className="block truncate text-sm" dir="ltr" style={{ textAlign: "start" }}>{l.file_name}</b>
                  <small className="text-xs text-muted">{fmt(l.counts.feeders ?? 0)} {t("nwFeeders")} · {fmt(l.counts.transformers ?? 0)} {t("nwTransformers")} · {fmt(l.counts.customers ?? 0)} {t("nwCustomers")}</small></span>
                <span className="text-xs text-muted"><bdi dir="ltr">{day(l.loaded_at)}</bdi></span>
              </div>
            ))}
          </div>
          <p className="mt-2 px-1 text-[12.5px] text-muted">{t("nwNext")}</p>
        </section>
      </div>
    </div>
  );
}
