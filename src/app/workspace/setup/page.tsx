"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { Loader2, CheckCircle2, Building2, ArrowRight } from "lucide-react";

type ApiResult<T> = { data?: T; error?: { message?: string } };
type TenantResult = { id: string; name: string; slug: string; role: string };
type PropertyResult = { id: string; name: string; slug: string; status: string; accommodationType?: string };

const inputClass = "mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-100";
const slugify = (value: string) => value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 63);

export default function WorkspaceSetupPage() {
  const router = useRouter();
  const { status } = useSession();
  const [tenantName, setTenantName] = useState("");
  const [tenantSlug, setTenantSlug] = useState("");
  const [tenantSlugEdited, setTenantSlugEdited] = useState(false);
  const [currency, setCurrency] = useState("PKR");
  const [locale, setLocale] = useState<"en" | "ur">("en");
  const [propertyName, setPropertyName] = useState("");
  const [accommodationType, setAccommodationType] = useState("guesthouse");
  const [propertySlug, setPropertySlug] = useState("");
  const [propertySlugEdited, setPropertySlugEdited] = useState(false);
  const [city, setCity] = useState("");
  const [countryCode, setCountryCode] = useState("PK");
  const [timezone, setTimezone] = useState("Asia/Karachi");
  const [createdTenant, setCreatedTenant] = useState<TenantResult | null>(null);
  const [createdProperty, setCreatedProperty] = useState<PropertyResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status !== "authenticated" || busy || createdProperty) return;
    setBusy(true);
    setError("");
    try {
      let tenant = createdTenant;
      if (!tenant) {
        const tenantResponse = await fetch("/api/tenants", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: tenantName.trim(), slug: tenantSlug, defaultCurrency: currency, defaultLocale: locale }),
        });
        const tenantBody = await tenantResponse.json() as ApiResult<TenantResult>;
        if (!tenantResponse.ok || !tenantBody.data) throw new Error(tenantBody.error?.message || "Workspace could not be created.");
        tenant = tenantBody.data;
        setCreatedTenant(tenant);
      }

      const propertyResponse = await fetch(`/api/tenants/${encodeURIComponent(tenant.slug)}/properties`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: propertyName.trim(),
          slug: propertySlug,
          accommodationType,
          timezone,
          locale,
          currency,
          address: { city: city.trim(), countryCode: countryCode.trim().toUpperCase() },
        }),
      });
      const propertyBody = await propertyResponse.json() as ApiResult<PropertyResult>;
      if (!propertyResponse.ok || !propertyBody.data) {
        throw new Error(propertyBody.error?.message || "Workspace is ready, but the property could not be created. Correct the details and retry.");
      }
      setCreatedProperty(propertyBody.data);
      router.push("/workspace");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Setup failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (status === "loading") return <div className="flex min-h-[50vh] items-center justify-center text-slate-500"><Loader2 className="mr-2 animate-spin"/>Loading account…</div>;
  if (status === "unauthenticated") return <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center"><h1 className="text-xl font-bold">Sign in to set up a workspace</h1><p className="mt-2 text-sm text-slate-600">An owner account is required to create a hospitality workspace.</p><Link href="/login?callbackUrl=/workspace/setup" className="mt-5 inline-flex rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white">Sign in</Link></div>;

  return <div className="mx-auto max-w-3xl space-y-6">
    <header><p className="text-xs font-bold uppercase tracking-[.16em] text-teal-700">Getting started</p><h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Set up your hospitality workspace</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Create your organization and first property. You can add rooms, rates, team members and payment methods from the workspace afterwards.</p></header>
    {createdTenant && <div role="status" className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"><CheckCircle2 className="mt-0.5 shrink-0" size={18}/><span><strong>{createdTenant.name}</strong> workspace created. Finish the property details below; your workspace will not be duplicated if you retry.</span></div>}
    {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
    <form onSubmit={submit} className="space-y-6">
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-center gap-3"><span className="rounded-xl bg-teal-50 p-2.5 text-teal-700"><Building2 size={20}/></span><div><h2 className="font-semibold text-slate-950">1. Organization</h2><p className="text-xs text-slate-500">Your private workspace and account defaults</p></div></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium text-slate-700 sm:col-span-2">Organization name<input required minLength={2} maxLength={120} disabled={Boolean(createdTenant)} className={inputClass} value={tenantName} onChange={e => {setTenantName(e.target.value); if (!tenantSlugEdited) setTenantSlug(slugify(e.target.value));}} placeholder="e.g. Serenity Hospitality"/></label>
          <label className="text-sm font-medium text-slate-700 sm:col-span-2">Workspace URL slug<input required minLength={3} maxLength={63} pattern="[a-z0-9]+(-[a-z0-9]+)*" disabled={Boolean(createdTenant)} className={inputClass} value={tenantSlug} onChange={e => {setTenantSlug(e.target.value.toLowerCase());setTenantSlugEdited(true);}} placeholder="serenity-hospitality"/><span className="mt-1 block text-xs text-slate-500">Lowercase letters, numbers and hyphens only.</span></label>
          <label className="text-sm font-medium text-slate-700">Default currency<select disabled={Boolean(createdTenant)} className={inputClass} value={currency} onChange={e => setCurrency(e.target.value)}><option value="PKR">PKR — Pakistani Rupee</option><option value="USD">USD — US Dollar</option><option value="EUR">EUR — Euro</option><option value="GBP">GBP — Pound Sterling</option><option value="AED">AED — UAE Dirham</option><option value="SAR">SAR — Saudi Riyal</option></select></label>
          <label className="text-sm font-medium text-slate-700">Default language<select disabled={Boolean(createdTenant)} className={inputClass} value={locale} onChange={e => setLocale(e.target.value as "en" | "ur")}><option value="en">English</option><option value="ur">اردو (Urdu — content locale; full UI translation pending)</option></select></label>
        </div>
      </section>
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div><h2 className="font-semibold text-slate-950">2. First property</h2><p className="text-xs text-slate-500">The hotel, resort, guesthouse or other property you manage</p></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium text-slate-700 sm:col-span-2">Property name<input required minLength={2} maxLength={120} className={inputClass} value={propertyName} onChange={e => {setPropertyName(e.target.value);if (!propertySlugEdited) setPropertySlug(slugify(e.target.value));}} placeholder="e.g. Serenity Guest House"/></label>
          <label className="text-sm font-medium text-slate-700">Accommodation type<select className={inputClass} value={accommodationType} onChange={e => setAccommodationType(e.target.value)}><option value="hotel">Hotel</option><option value="resort">Resort</option><option value="guesthouse">Guesthouse</option><option value="hostel">Hostel</option><option value="apartment">Apartment</option><option value="villa">Villa</option><option value="other">Other</option></select></label>
          <label className="text-sm font-medium text-slate-700 sm:col-span-2">Property URL slug<input required minLength={2} maxLength={63} pattern="[a-z0-9]+(-[a-z0-9]+)*" className={inputClass} value={propertySlug} onChange={e => {setPropertySlug(e.target.value.toLowerCase());setPropertySlugEdited(true);}} placeholder="serenity-guest-house"/></label>
          <label className="text-sm font-medium text-slate-700">City<input required maxLength={100} className={inputClass} value={city} onChange={e => setCity(e.target.value)} placeholder="Karachi"/></label>
          <label className="text-sm font-medium text-slate-700">Country code<input required minLength={2} maxLength={2} pattern="[A-Za-z]{2}" className={inputClass} value={countryCode} onChange={e => setCountryCode(e.target.value.toUpperCase())} placeholder="PK"/></label>
          <label className="text-sm font-medium text-slate-700 sm:col-span-2">Property timezone<select className={inputClass} value={timezone} onChange={e => setTimezone(e.target.value)}><option value="Asia/Karachi">Pakistan — Asia/Karachi</option><option value="Asia/Dubai">UAE — Asia/Dubai</option><option value="Asia/Riyadh">Saudi Arabia — Asia/Riyadh</option><option value="Europe/London">United Kingdom — Europe/London</option><option value="Europe/Paris">Central Europe — Europe/Paris</option><option value="America/New_York">US Eastern — America/New_York</option><option value="America/Los_Angeles">US Pacific — America/Los_Angeles</option><option value="UTC">UTC</option></select></label>
        </div>
      </section>
      <div className="flex flex-wrap items-center justify-between gap-3"><Link href="/workspace" className="text-sm font-medium text-slate-600 hover:text-slate-900">Back to workspace</Link><button type="submit" disabled={busy || Boolean(createdProperty) || !tenantName.trim() && !createdTenant || !propertyName.trim() || !city.trim()} className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50">{busy ? <><Loader2 size={16} className="animate-spin"/>Creating…</> : <>Create workspace and property<ArrowRight size={16}/></>}</button></div>
    </form>
  </div>;
}
