import Link from "next/link";
import { WifiOff, RefreshCw } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "You are offline", robots: { index: false, follow: false } };

export default function OfflinePage() {
  return <section className="flex min-h-screen items-center justify-center bg-[var(--background)] px-5 py-16 text-[var(--foreground)]">
    <section className="w-full max-w-lg rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center shadow-[var(--shadow-soft)]">
      <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--surface-muted)] text-[var(--accent-strong)]"><WifiOff size={28}/></span>
      <p className="mt-6 text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]">Connection unavailable</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">You’re offline</h1>
      <p className="mt-3 text-sm leading-7 text-[var(--muted)]">Reconnect to the internet and try again. Private workspace data and account actions are never stored for offline use.</p>
      <Link href="/" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[var(--accent-strong)] px-5 py-3 text-sm font-semibold text-white"><RefreshCw size={16}/>Try again</Link>
    </section>
  </section>;
}
