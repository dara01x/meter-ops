import { useLanguage } from "@/i18n/LanguageContext";
import { PAGES, type PageKey } from "@/app/pages";

/** The page's name and one-line description in the current language. */
export function usePageText() {
  const { lang } = useLanguage();
  return (k: PageKey) => {
    const [title, about] = PAGES[k][lang];
    return { title, about };
  };
}
