"use client";

import { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { localeMessages } from "@/lib/localeMessages";
import type { Locale, LocaleMessageKey } from "@/lib/localeMessages";

type LocaleContextValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: LocaleMessageKey) => string;
};
const LocaleContext = createContext<LocaleContextValue | null>(null);

export default function LocaleProvider({ children, initialLocale }: { children: ReactNode; initialLocale: Locale }) {
  const subscribe = useCallback((onChange: () => void) => {
    window.addEventListener("zs-locale-change", onChange);
    return () => window.removeEventListener("zs-locale-change", onChange);
  }, []);
  const getSnapshot = useCallback((): Locale => (
    document.cookie.split(";").some((entry) => entry.trim() === "zs-locale=ur") ? "ur" : "en"
  ), []);
  const getServerSnapshot = useCallback(() => initialLocale, [initialLocale]);
  const locale = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setLocale = useCallback((next: Locale) => {
    document.cookie = `zs-locale=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;
    document.documentElement.lang = next;
    document.documentElement.dir = next === "ur" ? "rtl" : "ltr";
    window.dispatchEvent(new Event("zs-locale-change"));
  }, []);
  const t = useCallback((key: LocaleMessageKey) => localeMessages[locale][key], [locale]);
  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const value = useContext(LocaleContext);
  if (!value) throw new Error("useLocale must be used within LocaleProvider.");
  return value;
}
