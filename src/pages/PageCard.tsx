import { Link } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { HUES, mixHex } from "@/app/hues";
import { PAGES, type PageKey } from "@/app/pages";
import { useLanguage } from "@/i18n/LanguageContext";
import { usePageText } from "@/components/layout/usePage";
import { PhasePill } from "./PhasePill";

// A section card: computer = tall card with a colour wash from the top corner; phone = a row with a wash from the start.
export function PageCard({ page }: { page: PageKey }) {
  const { lang } = useLanguage();
  const rtl = lang === "ar";
  const { title, about } = usePageText()(page);
  const h = HUES[PAGES[page].hue];
  const edge = mixHex(h.tint, h.color, 0.18);
  const stroke = mixHex(h.tint, h.color, 0.3);
  return (
    <Link to={`/${page}`} style={{ borderColor: edge }}
      className="transition-soft hover-lift group relative flex items-center gap-3 overflow-hidden rounded-[18px] border bg-paper p-3 shadow-soft md:flex-col md:items-stretch md:gap-0 md:rounded-card md:p-0 md:hover:-translate-y-[3px] md:hover:shadow-lift">
      <span aria-hidden className="absolute inset-0 md:hidden" style={{ background: `linear-gradient(${rtl ? 270 : 90}deg, ${h.tint} 0%, #fff 60%)` }} />
      <span className="relative flex flex-none items-start justify-between md:h-[84px] md:px-4 md:pt-4">
        <span aria-hidden className="absolute inset-0 hidden md:block" style={{ background: `radial-gradient(130% 150% at ${rtl ? "0%" : "100%"} 0%, ${h.tint} 0%, #fff 72%)` }} />
        <span className="relative grid h-11 w-11 place-items-center rounded-[13px] bg-paper md:h-[46px] md:w-[46px] md:rounded-tile"
          style={{ color: h.color, border: `1px solid ${stroke}`, boxShadow: `0 8px 18px -10px ${h.color}` }}>
          <Icon name={PAGES[page].icon} className="h-[21px] w-[21px] md:h-[22px] md:w-[22px]" />
        </span>
        <span aria-hidden className="pointer-events-none absolute -bottom-[30px] hidden opacity-[.07] [inset-inline-end:-14px] md:block" style={{ color: h.color }}>
          <Icon name={PAGES[page].icon} className="h-24 w-24" />
        </span>
      </span>
      <span className="relative flex min-w-0 flex-1 items-center gap-3 md:flex-col md:items-stretch md:gap-1 md:px-4 md:pb-4 md:pt-1.5">
        <span className="flex min-w-0 flex-1 flex-col">
          <b className="text-[15px] md:text-base">{title}</b>
          <span className="text-[12.5px] leading-relaxed text-muted md:text-[13px]">{about}</span>
        </span>
        <span className="flex items-center justify-between md:mt-2.5">
          <span className="hidden md:inline"><PhasePill page={page} /></span>
          <span className="grid h-8 w-8 place-items-center rounded-full transition-transform duration-200 group-hover:translate-x-[3px] rtl:group-hover:-translate-x-[3px]"
            style={{ background: h.tint, color: h.color }}>
            <Icon name="arrow" className="h-4 w-4 rtl:-scale-x-100" />
          </span>
        </span>
      </span>
    </Link>
  );
}
