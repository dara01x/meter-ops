import { Icon } from "@/components/ui/Icon";
import { PAGES, type PageKey } from "@/app/pages";
import { usePageText } from "@/components/layout/usePage";
import { PhaseTag } from "./PhaseTag";

// Shown for every page not built yet: what it will hold and the phase that builds it.
export function PlaceholderPage({ page }: { page: PageKey }) {
  const { title, about } = usePageText()(page);
  return (
    <div className="mx-auto mt-6 flex max-w-xl flex-col items-center gap-2 rounded border border-dashed border-navy-200 bg-paper px-6 py-7 text-center">
      <span className="text-navy-500"><Icon name={PAGES[page].icon} className="h-[34px] w-[34px]" /></span>
      <h2 className="m-0 text-[17px] font-bold">{title}</h2>
      <p className="m-0 text-muted">{about}</p>
      <div className="mt-1"><PhaseTag phase={PAGES[page].phase} /></div>
    </div>
  );
}
