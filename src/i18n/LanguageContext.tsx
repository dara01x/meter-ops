import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { strings, type Lang, type StringKey } from "./strings";

const STORAGE_KEY = "mo-lang";

function readSavedLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "ar" || saved === "en") return saved;
  } catch {
    /* storage blocked: fall back to Arabic */
  }
  return "ar";
}

type LanguageValue = { lang: Lang; dir: "rtl" | "ltr"; t: (key: StringKey) => string; toggle: () => void };
const LanguageContext = createContext<LanguageValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(readSavedLang);
  const dir = lang === "ar" ? "rtl" : "ltr";

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    document.title = strings[lang].appName;
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      /* not saved: the choice still applies for this visit */
    }
  }, [lang, dir]);

  const t = useCallback((key: StringKey) => strings[lang][key], [lang]);
  const toggle = useCallback(() => setLang((l) => (l === "ar" ? "en" : "ar")), []);
  const value = useMemo(() => ({ lang, dir, t, toggle }) as LanguageValue, [lang, dir, t, toggle]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const v = useContext(LanguageContext);
  if (!v) throw new Error("useLanguage must be used inside LanguageProvider");
  return v;
}
