"use client";

import { useCallback, useSyncExternalStore } from "react";
import { WifiOff } from "lucide-react";
import { useLocale } from "@/components/LocaleProvider";

export default function OfflineStatus() {
  const { t, locale } = useLocale();
  const subscribe = useCallback((onChange: () => void) => {
    window.addEventListener("online", onChange);
    window.addEventListener("offline", onChange);
    return () => {
      window.removeEventListener("online", onChange);
      window.removeEventListener("offline", onChange);
    };
  }, []);
  const getSnapshot = useCallback(() => !navigator.onLine, []);
  const getServerSnapshot = useCallback(() => false, []);
  const offline = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  if (!offline) return null;
  return (
    <div role="status" lang={locale} dir={locale === "ur" ? "rtl" : "ltr"} className="fixed bottom-3 left-3 right-3 z-[100] mx-auto flex max-w-xl items-center gap-3 rounded-2xl border border-amber-300/40 bg-[#171a35] px-4 py-3 text-xs font-medium text-white shadow-2xl">
      <WifiOff size={16} className="shrink-0 text-amber-300"/>
      <span>{t("offline.body")}</span>
    </div>
  );
}
