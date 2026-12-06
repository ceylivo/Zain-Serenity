"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Heart, Loader2 } from "lucide-react";

export default function SaveStayButton({ tenantSlug, propertySlug, locale = "en" }: { tenantSlug: string; propertySlug: string; locale?: "en" | "ur" }) {
  const urdu = locale === "ur";
  const { status } = useSession();
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checkedKey, setCheckedKey] = useState("");
  const ready = status !== "authenticated" || checkedKey === `${tenantSlug}:${propertySlug}`;
  useEffect(() => {
    if (status !== "authenticated") return;
    let active = true;
    void fetch("/api/wishlist", { cache: "no-store" }).then(response => response.json()).then(body => {
      if (active && Array.isArray(body.data)) setSaved(body.data.some((item: { tenantSlug: string; slug: string }) => item.tenantSlug === tenantSlug && item.slug === propertySlug));
    }).catch(() => undefined).finally(() => { if (active) setCheckedKey(`${tenantSlug}:${propertySlug}`); });
    return () => { active = false; };
  }, [status, tenantSlug, propertySlug]);
  async function toggle() {
    if (status !== "authenticated" || busy) return;
    setBusy(true);
    try {
      const response = await fetch("/api/wishlist", { method: saved ? "DELETE" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tenantSlug, propertySlug }) });
      if (!response.ok) throw new Error(urdu ? "محفوظ رہائش اپ ڈیٹ نہیں ہو سکی۔" : "Unable to update saved stays.");
      window.dispatchEvent(new CustomEvent("zs:track", { detail: { eventName: saved ? "wishlist_removed" : "wishlist_saved" } }));
      setSaved(!saved);
    } finally { setBusy(false); }
  }
  if (status === "unauthenticated") return <Link href={`/login?callbackUrl=${encodeURIComponent(`/properties/${tenantSlug}/${propertySlug}`)}`} className="zs-interactive inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs font-semibold text-[var(--foreground)]"><Heart size={15}/>{urdu ? "رہائش محفوظ کریں" : "Save stay"}</Link>;
  return <button type="button" onClick={() => void toggle()} disabled={busy || !ready || status !== "authenticated"} aria-pressed={saved} className="zs-interactive inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs font-semibold text-[var(--foreground)] disabled:opacity-50">{busy ? <Loader2 size={15} className="animate-spin"/> : <Heart size={15} className={saved ? "fill-current text-rose-500" : ""}/>}{saved ? (urdu ? "محفوظ ہے" : "Saved") : (urdu ? "رہائش محفوظ کریں" : "Save stay")}</button>;
}
