"use client";

import { useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Activity, CalendarCheck, Eye, Loader2, Users } from "lucide-react";

type TenantItem = { id: string; role: string; tenant: { name: string; slug: string } };
type PropertyItem = { _id: string; name: string; slug: string };
type Report = {
  periodDays: number;
  views: number;
  uniqueVisitors: number;
  bookingStarts: number;
  bookings: number;
  averageRating: number;
  reviewCount: number;
  dailyViews: { _id: string; views: number }[];
};
type ApiError = { error?: { message?: string } | string };
const number = (value: number) => new Intl.NumberFormat().format(value);

async function readJson<T>(response: Response): Promise<T> {
  const body = await response.json() as T & ApiError;
  if (!response.ok) {
    const message = typeof body.error === "string" ? body.error : body.error?.message;
    throw new Error(message || "The request could not be completed.");
  }
  return body;
}

export default function WorkspaceInsightsPage() {
  const { status } = useSession();
  const router = useRouter();
  const [tenants, setTenants] = useState<TenantItem[]>([]);
  const [tenantSlug, setTenantSlug] = useState("");
  const [properties, setProperties] = useState<PropertyItem[]>([]);
  const [propertySlug, setPropertySlug] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingProperties, setLoadingProperties] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login?callbackUrl=/workspace/insights");
      return;
    }
    if (status !== "authenticated") return;

    const controller = new AbortController();
    async function loadTenants() {
      try {
        const response = await fetch("/api/tenants", { signal: controller.signal, cache: "no-store" });
        const body = await readJson<{ data?: TenantItem[] }>(response);
        if (controller.signal.aborted) return;
        const items = Array.isArray(body.data) ? body.data : [];
        setTenants(items);
        setTenantSlug(current => current || items[0]?.tenant.slug || "");
        if (!items.length) setLoading(false);
      } catch (cause) {
        if (controller.signal.aborted) return;
        setError(cause instanceof Error ? cause.message : "Could not load workspaces.");
        setLoading(false);
      }
    }
    void loadTenants();
    return () => controller.abort();
  }, [status, router]);

  useEffect(() => {
    if (!tenantSlug) {
      setProperties([]);
      setPropertySlug("");
      setLoadingProperties(false);
      return;
    }
    const controller = new AbortController();
    async function loadProperties() {
      setLoadingProperties(true);
      try {
        const response = await fetch("/api/tenants/" + encodeURIComponent(tenantSlug) + "/properties", {
          signal: controller.signal,
          cache: "no-store",
        });
        const body = await readJson<{ data?: PropertyItem[] }>(response);
        if (controller.signal.aborted) return;
        const items = Array.isArray(body.data) ? body.data : [];
        setProperties(items);
        setPropertySlug(current => items.some(item => item.slug === current) ? current : items[0]?.slug || "");
        if (!items.length) {
          setReport(null);
          setLoading(false);
        }
      } catch (cause) {
        if (controller.signal.aborted) return;
        setProperties([]);
        setPropertySlug("");
        setReport(null);
        setError(cause instanceof Error ? cause.message : "Could not load properties.");
        setLoading(false);
      } finally {
        if (!controller.signal.aborted) setLoadingProperties(false);
      }
    }
    void loadProperties();
    return () => controller.abort();
  }, [tenantSlug]);

  useEffect(() => {
    if (!tenantSlug || !propertySlug) return;
    const controller = new AbortController();
    async function loadReport() {
      setError("");
      try {
        const response = await fetch(
          "/api/tenants/" + encodeURIComponent(tenantSlug) + "/properties/" + encodeURIComponent(propertySlug) + "/analytics",
          { signal: controller.signal, cache: "no-store" },
        );
        const body = await readJson<{ data: Report }>(response);
        if (!controller.signal.aborted) setReport(body.data);
      } catch (cause) {
        if (controller.signal.aborted) return;
        setReport(null);
        setError(cause instanceof Error ? cause.message : "Could not load the property report.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void loadReport();
    return () => controller.abort();
  }, [tenantSlug, propertySlug]);

  const cards = useMemo(() => [
    { label: "Property detail views", value: report?.views ?? 0, icon: Eye },
    { label: "Unique visitors", value: report?.uniqueVisitors ?? 0, icon: Users },
    { label: "Booking flow starts", value: report?.bookingStarts ?? 0, icon: Activity },
    { label: "Bookings created", value: report?.bookings ?? 0, icon: CalendarCheck },
    { label: "Average guest rating", value: report?.averageRating ? Number(report.averageRating.toFixed(1)) : 0, icon: CalendarCheck },
    { label: "Published reviews", value: report?.reviewCount ?? 0, icon: CalendarCheck },
  ], [report]);

  function selectTenant(nextSlug: string) {
    setTenantSlug(nextSlug);
    setProperties([]);
    setPropertySlug("");
    setReport(null);
    setLoading(true);
    setError("");
  }

  function selectProperty(nextSlug: string) {
    setPropertySlug(nextSlug);
    setReport(null);
    setLoading(true);
    setError("");
  }

  return (
    <div className="mx-auto w-full max-w-none space-y-7" data-workspace-canvas>
      <header>
        <p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]">Property performance</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Understand how guests find you.</h1>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--muted)]">
          A private report for properties you are authorized to manage. Traffic and booking counts are measured from recorded platform events and reservation records.
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_auto]">
        <label className="text-xs font-semibold text-[var(--muted)]">
          Workspace
          <select value={tenantSlug} onChange={event => selectTenant(event.target.value)} disabled={!tenants.length}
            className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm text-[var(--foreground)]">
            {tenants.map(item => <option key={item.id} value={item.tenant.slug}>{item.tenant.name}</option>)}
          </select>
        </label>
        <label className="text-xs font-semibold text-[var(--muted)]">
          Property
          <select value={propertySlug} onChange={event => selectProperty(event.target.value)} disabled={!properties.length || loadingProperties}
            className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm text-[var(--foreground)]">
            {properties.map(item => <option key={item._id} value={item.slug}>{item.name}</option>)}
          </select>
        </label>
        <div className="flex items-end text-xs text-[var(--muted)]">Last 30 days · updates on selection</div>
      </div>

      {error ? <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/5 px-4 py-3 text-sm text-red-600">{error}</p> : null}
      {loading || loadingProperties ? (
        <div className="flex items-center gap-2 py-16 text-sm text-[var(--muted)]"><Loader2 className="animate-spin" size={18}/>Loading property report…</div>
      ) : report ? (
        <>
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {cards.map(({ label, value, icon: Icon }) => (
              <article key={label} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
                <div className="flex items-center justify-between"><p className="text-xs font-semibold text-[var(--muted)]">{label}</p><Icon size={17} className="text-[var(--accent-strong)]"/></div>
                <p className="mt-4 text-3xl font-semibold tabular-nums">{number(value)}</p>
              </article>
            ))}
          </section>
          <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7">
            <div className="flex items-center justify-between gap-3">
              <div><h2 className="font-semibold">Daily property views</h2><p className="mt-1 text-xs text-[var(--muted)]">Views per day across the selected 30-day period</p></div>
            </div>
            {report.dailyViews.length ? (
              <div className="mt-6 flex h-44 items-end gap-1.5" role="img" aria-label="Daily property views bar chart">
                {report.dailyViews.map(item => {
                  const peak = Math.max(1, ...report.dailyViews.map(day => day.views));
                  const height = Math.max(4, Math.round(item.views / peak * 132));
                  return <div key={item._id} className="group relative flex min-w-0 flex-1 flex-col items-center justify-end">
                    <div title={item._id + ": " + item.views + " views"} className="w-full max-w-8 rounded-t-md bg-[var(--accent)]/80 transition hover:bg-[var(--accent-strong)]" style={{ height }}/>
                    <span className="mt-2 hidden text-[9px] text-[var(--muted)] sm:block">{item._id.slice(5)}</span>
                  </div>;
                })}
              </div>
            ) : <p className="py-12 text-center text-sm text-[var(--muted)]">No property views were recorded in this period.</p>}
          </section>
        </>
      ) : (
        <div className="rounded-2xl border border-dashed border-[var(--border)] p-10 text-center text-sm text-[var(--muted)]">
          {tenants.length === 0 ? "No workspace access is available for this account." : properties.length === 0 ? "This workspace has no properties to report on." : "Select a workspace and property to view its report."}
        </div>
      )}
    </div>
  );
}
