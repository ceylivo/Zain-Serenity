import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { canManagePlatform } from "@/lib/platformAccess";

export const metadata = { title: "Release status | Platform control", robots: { index: false, follow: false } };

function configured(...values: Array<string | undefined>) { return values.every(value => Boolean(value?.trim())); }
function safeOrigin(value: string | undefined) {
  if (!value) return false;
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}

export default async function PlatformReleasePage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !canManagePlatform(session.user)) redirect("/platform");
  const env = process.env;
  const commit = env.CF_PAGES_COMMIT_SHA || env.GITHUB_SHA || env.BUILD_COMMIT_SHA || "";
  const branch = env.CF_PAGES_BRANCH || env.GITHUB_REF_NAME || "";
  const cloudflareRuntime = Boolean(env.CF_PAGES || env.CF_WORKER || env.CLOUDFLARE_ENV || env.CLOUDFLARE_RUNTIME === "workers");
  const cloudinaryValues = [env.CLOUDINARY_CLOUD_NAME, env.CLOUDINARY_API_KEY, env.CLOUDINARY_API_SECRET].map(value => Boolean(value?.trim()));
  const cloudinaryPartial = cloudinaryValues.some(Boolean) && !cloudinaryValues.every(Boolean);
  const stripeModeValid = (env.STRIPE_MODE || "test") === "test";
  const checks = [
    { label: "Cloudflare runtime marker", ok: cloudflareRuntime, detail: cloudflareRuntime ? "Cloudflare deployment metadata detected." : "No Cloudflare runtime marker detected in this process." },
    { label: "Canonical HTTPS origin", ok: safeOrigin(env.NEXT_PUBLIC_BASE_URL), detail: safeOrigin(env.NEXT_PUBLIC_BASE_URL) ? "Canonical public origin is configured over HTTPS." : "Set NEXT_PUBLIC_BASE_URL to the production HTTPS origin." },
    { label: "MongoDB connection", ok: configured(env.MONGODB_URI), detail: configured(env.MONGODB_URI) ? "MongoDB connection string is configured; live connectivity is not tested by this page." : "MONGODB_URI is missing." },
    { label: "Authentication secret", ok: configured(env.NEXTAUTH_SECRET), detail: configured(env.NEXTAUTH_SECRET) ? "NEXTAUTH_SECRET is configured; its value is never displayed." : "NEXTAUTH_SECRET is missing." },
    { label: "Authentication origin", ok: safeOrigin(env.NEXTAUTH_URL), detail: safeOrigin(env.NEXTAUTH_URL) ? "NEXTAUTH_URL is configured over HTTPS." : "Set NEXTAUTH_URL to the production HTTPS origin." },
    { label: "Email delivery", ok: configured(env.EMAIL_USER, env.EMAIL_PASS), detail: configured(env.EMAIL_USER, env.EMAIL_PASS) ? "Required email credentials are present; delivery is not tested here." : "EMAIL_USER or EMAIL_PASS is missing." },
    { label: "Cloudinary media", ok: !cloudinaryPartial, detail: cloudinaryPartial ? "Configure all three Cloudinary settings or leave the optional integration disabled." : cloudinaryValues.every(Boolean) ? "Cloudinary credentials are present; upload is not tested here." : "Optional Cloudinary integration is not configured." },
    { label: "Stripe mode", ok: stripeModeValid, detail: stripeModeValid ? "Stripe remains in test mode; live charging is intentionally disabled." : "STRIPE_MODE must remain test until a separately approved release." },
  ];
  const ready = checks.every(check => check.ok);
  return <div className="space-y-7"><header><p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]">Platform governance</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Release status centre</h1><p className="mt-3 max-w-3xl text-sm leading-7 text-[var(--muted)]">A safe configuration preflight for the current runtime. It never displays secret values and does not claim that a provider connection or Cloudflare Workerd compatibility has been exercised.</p></header><section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><p className="text-xs text-[var(--muted)]">Readiness checks</p><p className="mt-2 text-3xl font-semibold tabular-nums">{checks.filter(item=>item.ok).length}/{checks.length}</p></article><article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><p className="text-xs text-[var(--muted)]">Commit</p><p className="mt-2 break-all font-mono text-sm">{commit ? commit.slice(0,12) : "Not provided"}</p></article><article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><p className="text-xs text-[var(--muted)]">Branch</p><p className="mt-2 text-sm font-semibold">{branch || "Not provided"}</p></article><article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><p className="text-xs text-[var(--muted)]">Runtime</p><p className="mt-2 text-sm font-semibold">{cloudflareRuntime ? "Cloudflare marker detected" : env.NODE_ENV === "development" ? "Local development" : "Unverified runtime"}</p></article></section><section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]"><div className="border-b border-[var(--border)] px-5 py-4"><h2 className="font-semibold">Configuration preflight</h2><p className="mt-1 text-xs text-[var(--muted)]">{ready ? "All configured checks passed; live provider verification remains separate." : "Resolve the missing configuration before staging release review."}</p></div><div className="divide-y divide-[var(--border)]">{checks.map(check=><div key={check.label} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-semibold">{check.label}</p><p className="mt-1 text-xs leading-5 text-[var(--muted)]">{check.detail}</p></div><span className={"w-fit rounded-full px-3 py-1.5 text-xs font-semibold "+(check.ok?"bg-emerald-100 text-emerald-800":"bg-amber-100 text-amber-800")}>{check.ok ? "Configured" : "Not verified / disabled"}</span></div>)}</div></section><p className="text-xs leading-6 text-[var(--muted)]">Live Stripe charging remains intentionally disabled. This page does not replace GitHub Actions CI, Cloudflare Workerd tests, a staging deployment, MongoDB transaction validation, backup/restore drills, SMTP delivery tests, media upload tests, accessibility review or production release approval.</p></div>;
}
