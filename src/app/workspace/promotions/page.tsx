"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { BadgePercent, Building2, Loader2, PauseCircle, PlayCircle, RefreshCw, Tag } from "lucide-react";

type Membership = { id: string; role: string; tenant: { name: string; slug: string } };
type Property = { _id: string; name: string; slug: string; currency: string };
type Promotion = {
  _id: string; code: string; name: string; status: "draft" | "scheduled" | "active" | "paused" | "expired" | "archived";
  discountType: "percentage" | "fixed"; value: number; maxDiscount?: number; minimumSubtotal: number;
  currency: string; startsAt: string; endsAt: string; usageLimit?: number; redemptionCount: number;
};
type ApiBody<T> = { data?: T; error?: { message?: string } };
const input = "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900";

export default function PromotionsWorkspacePage() {
  const { status: authStatus } = useSession();
  const router = useRouter();
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [tenantSlug, setTenantSlug] = useState("");
  const [propertySlug, setPropertySlug] = useState("");
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [discountType, setDiscountType] = useState<"percentage" | "fixed">("percentage");
  const [value, setValue] = useState("10");
  const [maxDiscount, setMaxDiscount] = useState("");
  const [minimumSubtotal, setMinimumSubtotal] = useState("0");
  const [usageLimit, setUsageLimit] = useState("");
  const [startsAt, setStartsAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [endsAt, setEndsAt] = useState(() => { const date = new Date(); date.setDate(date.getDate()+30); return date.toISOString().slice(0,10); });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const membership = useMemo(() => memberships.find((item) => item.tenant.slug === tenantSlug), [memberships, tenantSlug]);
  const canManage = ["tenant_owner", "property_manager"].includes(membership?.role ?? "");
  const property = useMemo(() => properties.find((item) => item.slug === propertySlug), [properties, propertySlug]);
  const base = tenantSlug && propertySlug
    ? `/api/tenants/${encodeURIComponent(tenantSlug)}/properties/${encodeURIComponent(propertySlug)}/promotions`
    : "";

  const loadPromotions = useCallback(async () => {
    if (!base) return;
    const response = await fetch(base, { cache: "no-store" });
    const body = await response.json() as ApiBody<Promotion[]>;
    if (!response.ok) throw new Error(body.error?.message || "Unable to load promotions.");
    setPromotions(Array.isArray(body.data) ? body.data : []);
  }, [base]);

  useEffect(() => {
    if (authStatus === "unauthenticated") router.replace("/login?callbackUrl=/workspace/promotions");
    if (authStatus !== "authenticated") return;
    let active = true;
    void (async () => {
      try {
        const response = await fetch("/api/tenants", { cache: "no-store" });
        const body = await response.json() as ApiBody<Membership[]>;
        if (!response.ok) throw new Error(body.error?.message || "Unable to load workspaces.");
        if (active) setMemberships(Array.isArray(body.data) ? body.data : []);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load workspaces.");
      } finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [authStatus, router]);

  useEffect(() => {
    if (!tenantSlug) return;
    let active = true;
    void (async () => {
      try {
        const response = await fetch(`/api/tenants/${encodeURIComponent(tenantSlug)}/properties`, { cache: "no-store" });
        const body = await response.json() as ApiBody<Property[]>;
        if (!response.ok) throw new Error(body.error?.message || "Unable to load properties.");
        if (active) setProperties(Array.isArray(body.data) ? body.data : []);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load properties.");
      }
    })();
    return () => { active = false; };
  }, [tenantSlug]);

  useEffect(() => {
    if (!base) return;
    let active = true;
    void loadPromotions().catch((cause) => {
      if (active) setError(cause instanceof Error ? cause.message : "Unable to load promotions.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [base, loadPromotions]);

  const createPromotion = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!base || !property || !canManage) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch(base, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code, name, discountType, value: Number(value),
          ...(maxDiscount ? { maxDiscount: Number(maxDiscount) } : {}),
          minimumSubtotal: Number(minimumSubtotal), currency: property.currency,
          startsAt: new Date(`${startsAt}T00:00:00.000Z`).toISOString(),
          endsAt: new Date(`${endsAt}T23:59:59.999Z`).toISOString(),
          ...(usageLimit ? { usageLimit: Number(usageLimit) } : {}),
        }),
      });
      const body = await response.json() as ApiBody<Promotion>;
      if (!response.ok) throw new Error(body.error?.message || "Promotion could not be created.");
      setCode(""); setName(""); setNotice("Promotion created and scheduled according to its start/end dates.");
      await loadPromotions();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Promotion could not be created.");
    } finally { setSaving(false); }
  };

  const changeStatus = async (promotion: Promotion) => {
    const status = promotion.status === "active" ? "paused" : "active";
    setError(""); setNotice("");
    try {
      const response = await fetch(base, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: promotion._id, status }),
      });
      const body = await response.json() as ApiBody<Promotion>;
      if (!response.ok) throw new Error(body.error?.message || "Promotion status could not be updated.");
      setNotice(`${promotion.code} is now ${status}.`);
      await loadPromotions();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Promotion status could not be updated.");
    }
  };

  if (loading && authStatus !== "authenticated") return <main className="px-4 py-16 text-slate-600"><Loader2 className="mr-2 inline animate-spin"/>Loading promotions workspace…</main>;

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <header><p className="text-sm font-semibold uppercase tracking-wide text-indigo-700">Revenue tools</p><h1 className="mt-1 text-3xl font-bold text-slate-950">Promotions & coupon codes</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Create property-scoped offers with date windows, redemption limits and currency-safe discounts. Every discount is recalculated by the booking service—not trusted from the browser.</p></header>
        {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
        {notice && <div role="status" className="rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-sm text-indigo-900">{notice}</div>}
        <section className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
          <label className="text-sm font-medium text-slate-700">Tenant<select className={input} value={tenantSlug} onChange={(event) => { setLoading(true); setProperties([]); setPromotions([]); setPropertySlug(""); setTenantSlug(event.target.value); }}><option value="">Choose tenant</option>{memberships.map((item) => <option key={item.id} value={item.tenant.slug}>{item.tenant.name}</option>)}</select></label>
          <label className="text-sm font-medium text-slate-700">Property<select className={input} value={propertySlug} onChange={(event) => { setLoading(true); setPropertySlug(event.target.value); }}><option value="">Choose property</option>{properties.map((item) => <option key={item._id} value={item.slug}>{item.name} · {item.currency}</option>)}</select></label>
        </section>
        {!tenantSlug || !propertySlug ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-600"><Building2 className="mx-auto mb-3" size={30}/>Select a tenant and property to manage campaigns.</div> : <>
          {canManage && <form onSubmit={createPromotion} className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-3">
            <div className="sm:col-span-2 lg:col-span-3"><h2 className="text-lg font-bold text-slate-950">Create a campaign</h2><p className="text-sm text-slate-500">Codes are unique within this property. Leave maximum discount or redemption limit empty for no cap.</p></div>
            <label className="text-sm font-medium">Coupon code<input className={input} required minLength={3} maxLength={32} value={code} onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0,32))} placeholder="WELCOME10"/></label>
            <label className="text-sm font-medium">Campaign name<input className={input} required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} placeholder="Welcome offer"/></label>
            <label className="text-sm font-medium">Discount type<select className={input} value={discountType} onChange={(event) => setDiscountType(event.target.value as "percentage" | "fixed")}><option value="percentage">Percentage</option><option value="fixed">Fixed amount ({property?.currency})</option></select></label>
            <label className="text-sm font-medium">Discount value<input className={input} type="number" required min="0.01" step="0.01" max={discountType === "percentage" ? 100 : undefined} value={value} onChange={(event) => setValue(event.target.value)}/></label>
            <label className="text-sm font-medium">Maximum discount (optional)<input className={input} type="number" min="0" step="0.01" value={maxDiscount} onChange={(event) => setMaxDiscount(event.target.value)}/></label>
            <label className="text-sm font-medium">Minimum stay subtotal<input className={input} type="number" min="0" step="0.01" value={minimumSubtotal} onChange={(event) => setMinimumSubtotal(event.target.value)}/></label>
            <label className="text-sm font-medium">Redemption limit (optional)<input className={input} type="number" min="1" step="1" value={usageLimit} onChange={(event) => setUsageLimit(event.target.value)}/></label>
            <label className="text-sm font-medium">Starts on<input className={input} type="date" required value={startsAt} onChange={(event) => setStartsAt(event.target.value)}/></label>
            <label className="text-sm font-medium">Ends on<input className={input} type="date" required min={startsAt} value={endsAt} onChange={(event) => setEndsAt(event.target.value)}/></label>
            <div className="flex items-end"><button type="submit" disabled={saving || !code || !name || !startsAt || !endsAt || endsAt < startsAt} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-700 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{saving ? <Loader2 size={17} className="animate-spin"/> : <BadgePercent size={17}/>}Create promotion</button></div>
          </form>}
          <section className="space-y-3">
            <div className="flex items-center justify-between"><h2 className="text-xl font-bold text-slate-950">Campaigns</h2><button type="button" onClick={() => void loadPromotions()} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold"><RefreshCw size={15}/>Refresh</button></div>
            {loading ? <p className="rounded-xl bg-white p-6 text-sm text-slate-500">Loading campaigns…</p> : promotions.length === 0 ? <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-500"><Tag className="mx-auto mb-2"/>No promotions have been created for this property.</div> : <div className="grid gap-3 md:grid-cols-2">
              {promotions.map((promotion) => <article key={promotion._id} className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="flex items-start justify-between gap-3"><div><p className="font-mono text-sm font-bold tracking-wide text-indigo-700">{promotion.code}</p><h3 className="mt-1 font-bold text-slate-950">{promotion.name}</h3></div><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${promotion.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{promotion.status}</span></div>
                <p className="mt-3 text-2xl font-bold text-slate-950">{promotion.discountType === "percentage" ? `${promotion.value}% off` : `${promotion.currency} ${promotion.value} off`}</p>
                <p className="mt-1 text-xs text-slate-500">Minimum {promotion.currency} {promotion.minimumSubtotal} · {promotion.redemptionCount}{promotion.usageLimit ? ` / ${promotion.usageLimit}` : ""} redemptions</p>
                <p className="mt-2 text-xs text-slate-500">{new Date(promotion.startsAt).toLocaleDateString()} – {new Date(promotion.endsAt).toLocaleDateString()}</p>
                {canManage && promotion.status !== "archived" && <button type="button" onClick={() => void changeStatus(promotion)} className="mt-4 inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">{promotion.status === "active" ? <PauseCircle size={15}/> : <PlayCircle size={15}/>} {promotion.status === "active" ? "Pause campaign" : "Activate campaign"}</button>}
              </article>)}
            </div>}
          </section>
        </>}
      </div>
    </main>
  );
}
