import { Icon } from "@/components/ui/Icon";
import type { StringKey } from "@/i18n/strings";
import type { HexingState } from "@/data/control";

/** HEXING state → label, colours, icon. */
export const HX_CHIP: Record<HexingState, [StringKey, string, string]> = {
  registered: ["mtHxRegistered", "bg-[#e5f3ea] text-ok", "check"],
  refused: ["mtHxRefused", "bg-[#fbe9e3] text-bad", "x"],
  in_file: ["mtHxInFile", "bg-[#e8f0fa] text-[#1d5a9c]", "hexing"],
  not_sent: ["mtHxNotSent", "bg-paper-3 text-muted", "minus"],
};

export function Chip({ cls, icon, text }: { cls: string; icon?: string; text: string }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${cls}`}>
      {icon && <Icon name={icon as never} className="h-3 w-3" />}{text}
    </span>
  );
}
