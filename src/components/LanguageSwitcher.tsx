"use client";

import { Languages } from "lucide-react";
import { useLocale } from "@/components/LocaleProvider";

export default function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { locale, setLocale, t } = useLocale();
  return (
    <label className={`inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-xs font-semibold text-[var(--foreground)] ${compact ? "" : "sm:px-3"}`}>
      <Languages size={15} aria-hidden="true"/>
      <span className="sr-only">{t("language.label")}</span>
      <select
        aria-label={t("language.label")}
        value={locale}
        onChange={(event) => setLocale(event.target.value as "en" | "ur")}
        className="max-w-[76px] cursor-pointer bg-transparent outline-none"
      >
        <option value="en">{t("language.english")}</option>
        <option value="ur">{t("language.urdu")}</option>
      </select>
    </label>
  );
}
