import { useEffect, useState } from "react";
import { useLanguage } from "@/i18n/LanguageContext";
import { customerCounts, transformerDetails, type TransformerDetails } from "@/data/network";
import { mapLink } from "@/lib/location";

// The company's details of one transformer (from its network file), shown in the Lists panel.
export function TransformerCard({ id, card, lab }: { id: number; card: string; lab: string }) {
  const { t } = useLanguage();
  const [d, setD] = useState<TransformerDetails | null | undefined>(undefined);
  const [c, setC] = useState<{ regular: number; encroachment: number } | null>(null);
  useEffect(() => {
    transformerDetails(id).then(setD).catch(() => setD(null));
    customerCounts(id).then(setC).catch(() => setC(null));
  }, [id]);
  if (d === undefined || d === null) return null;
  const rows: [string, string | number | null][] = [
    [t("trCode"), d.code], [t("trCap"), d.capacity_kva ? `${d.capacity_kva} kVA` : null], [t("trKind"), d.kind], [t("trState"), d.qualified],
    [t("trSerial"), d.serial], [t("trPole"), d.pole_no], [t("trOrigin"), d.origin], [t("trSupply"), d.supply],
    [t("trHv"), d.hv_fuse], [t("trLv"), d.lv_breaker], [t("trArrester"), d.arrester], [t("trCable"), d.cable],
  ];
  return (
    <div className={card}>
      <span className={lab}>{t("trCard")}</span>
      {d.needs_check && <p className="mb-2 mt-0 rounded-ctl border border-[#f0c4b8] bg-[#fbe9e3] px-3 py-2 text-[12.5px] text-[#a4402c]">{t("trCheck")}: {d.needs_check}</p>}
      <div className="grid grid-cols-2 gap-2">
        {rows.filter(([, v]) => v !== null && v !== "").map(([k, v]) => (
          <div key={k} className="rounded-ctl bg-paper-2 px-3 py-2"><span className="block text-[11.5px] text-muted">{k}</span><b className="text-[13.5px]"><bdi>{v}</bdi></b></div>
        ))}
      </div>
      {(d.place || d.latitude) && (
        <p className="mb-0 mt-2 text-[13px]"><bdi>{d.place}</bdi>{d.latitude != null && d.longitude != null && <> · <a className="font-semibold text-[#2563a8]" href={mapLink(d.latitude, d.longitude)} target="_blank" rel="noreferrer">{t("trMap")} ↗</a></>}</p>
      )}
      {d.notes && <p className="mb-0 mt-2 rounded-ctl bg-gold-50 px-3 py-2 text-[13px]"><bdi>{d.notes}</bdi></p>}
      {c && <p className="mb-0 mt-2 text-[12.5px] text-muted">{t("trCustomers").replace("{r}", String(c.regular)).replace("{e}", String(c.encroachment))}</p>}
    </div>
  );
}
