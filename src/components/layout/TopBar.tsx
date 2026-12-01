import { Icon } from "@/components/ui/Icon";
import { useLanguage } from "@/i18n/LanguageContext";
import { Avatar } from "./Avatar";

export function TopBar({ title, userName, roleName }: { title: string; userName: string; roleName: string }) {
  const { t, toggle } = useLanguage();
  return (
    <header className="flex h-16 flex-none items-center gap-6 border-b border-line bg-paper px-6">
      <h1 className="m-0 min-w-0 flex-1 truncate text-lg font-bold">{title}</h1>
      <div className="flex items-center gap-4">
        <button onClick={toggle} className="transition-soft inline-flex items-center gap-1.5 rounded-sm border border-line bg-paper px-2.5 py-1.5 text-[13px] hover:border-navy-200">
          <Icon name="globe" className="h-4 w-4" />
          {t("switchLang")}
        </button>
        <span className="h-[30px] w-px flex-none bg-line" aria-hidden="true" />
        <div className="flex items-center gap-2.5 text-[13.5px] font-semibold leading-tight">
          <Avatar text={userName} />
          <span>
            {userName}
            <small className="block text-[11.5px] font-normal text-muted">{roleName}</small>
          </span>
        </div>
        <button title={t("signOutLater")} aria-label={t("signOut")}
          className="transition-soft grid h-9 w-9 place-items-center rounded-sm border border-line bg-paper text-muted hover:border-navy-200 hover:text-ink">
          <Icon name="signOut" />
        </button>
      </div>
    </header>
  );
}
