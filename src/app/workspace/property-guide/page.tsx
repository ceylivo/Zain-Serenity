"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useLocale } from "@/components/LocaleProvider";
import { Plus, Trash2, Save, Loader2, Wifi, Clock3, ShieldCheck } from "lucide-react";

type Membership = { id: string; role: string; tenant: { name: string; slug: string } };
type Property = { _id: string; name: string; slug: string };
type Facility = { name: string; hours: string; details: string };
type Recommendation = { name: string; category: string; location: string; description: string };
type Guide = { wifi: { networkName: string; password: string; instructions: string }; arrivalInstructions: string; houseRules: string; checkoutInstructions: string; emergencyContact: { label: string; phone: string }; facilities: Facility[]; localRecommendations: Recommendation[] };
type Api<T> = { data?: T; error?: { message?: string } };
const blank: Guide = { wifi: { networkName: "", password: "", instructions: "" }, arrivalInstructions: "", houseRules: "", checkoutInstructions: "", emergencyContact: { label: "", phone: "" }, facilities: [], localRecommendations: [] };

export default function PropertyGuideWorkspacePage() {
  const { status } = useSession();
  const { t } = useLocale();
  const router = useRouter();
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [tenantSlug, setTenantSlug] = useState("");
  const [propertySlug, setPropertySlug] = useState("");
  const [guide, setGuide] = useState<Guide>(blank);
  const [loadedBase, setLoadedBase] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const base = tenantSlug && propertySlug ? "/api/tenants/" + encodeURIComponent(tenantSlug) + "/properties/" + encodeURIComponent(propertySlug) + "/guide" : "";

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login?callbackUrl=/workspace/property-guide");
    if (status !== "authenticated") return;
    let active = true;
    void fetch("/api/tenants", { cache: "no-store" }).then(async response => {
      const body = await response.json() as Api<Membership[]>;
      if (!response.ok) throw new Error(body.error?.message || "Unable to load workspaces.");
      if (active) { const rows = (body.data ?? []).filter(item => ["tenant_owner", "property_manager"].includes(item.role)); setMemberships(rows); if (rows[0]) setTenantSlug(rows[0].tenant.slug); }
    }).catch(cause => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load workspaces."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [status, router]);

  useEffect(() => {
    if (!tenantSlug) return;
    let active = true;
    void fetch("/api/tenants/" + encodeURIComponent(tenantSlug) + "/properties", { cache: "no-store" }).then(async response => {
      const body = await response.json() as Api<Property[]>;
      if (!response.ok) throw new Error(body.error?.message || "Unable to load properties.");
      if (active) { const rows = body.data ?? []; setProperties(rows); setPropertySlug(current => rows.some(item => item.slug === current) ? current : rows[0]?.slug ?? ""); }
    }).catch(cause => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load properties."); });
    return () => { active = false; };
  }, [tenantSlug]);

  useEffect(() => {
    if (!base) return;
    let active = true;
    void fetch(base, { cache: "no-store" }).then(async response => {
      const body = await response.json() as Api<Guide>;
      if (!response.ok) throw new Error(body.error?.message || "Unable to load property guide.");
      if (active) {
        setGuide({ ...blank, ...(body.data ?? {}), wifi: { ...blank.wifi, ...(body.data?.wifi ?? {}) }, emergencyContact: { ...blank.emergencyContact, ...(body.data?.emergencyContact ?? {}) }, facilities: body.data?.facilities ?? [], localRecommendations: body.data?.localRecommendations ?? [] });
        setError("");
        setLoadedBase(base);
      }
    }).catch(cause => {
      if (active) { setGuide(blank); setError(cause instanceof Error ? cause.message : "Unable to load property guide."); setLoadedBase(base); }
    });
    return () => { active = false; };
  }, [base]);

  const update = (key: keyof Guide, value: unknown) => setGuide(current => ({ ...current, [key]: value }));
  const save = async (event: React.FormEvent) => {
    event.preventDefault(); if (!base || saving) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch(base, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(guide) });
      const body = await response.json() as Api<Guide>;
      if (!response.ok) throw new Error(body.error?.message || "Property guide could not be saved.");
      setGuide({ ...guide, ...(body.data ?? {}) }); setNotice(t("propertyGuide.saved"));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Property guide could not be saved."); }
    finally { setSaving(false); }
  };

  const field = "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--foreground)] outline-none focus:border-[var(--accent)]";
  const area = field + " min-h-28 resize-y";
  const section = "rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6";
  if (loading || (base && loadedBase !== base)) return <main className="p-8 text-sm text-[var(--muted)]">{t("common.loading")}</main>;

  return <main className="mx-auto max-w-5xl space-y-7 p-4 sm:p-8">
    <header><p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]">{t("propertyGuide.eyebrow")}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">{t("propertyGuide.title")}</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--muted)]">{t("propertyGuide.description")}</p></header>
    <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold">{t("workspace.selectWorkspace")}<select className={field+" mt-2"} value={tenantSlug} onChange={event=>setTenantSlug(event.target.value)}>{memberships.map(item=><option key={item.id} value={item.tenant.slug}>{item.tenant.name}</option>)}</select></label><label className="text-xs font-semibold">{t("workspace.selectProperty")}<select className={field+" mt-2"} value={propertySlug} onChange={event=>setPropertySlug(event.target.value)}>{properties.map(item=><option key={item._id} value={item.slug}>{item.name}</option>)}</select></label></div>
    {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    <form onSubmit={save} className="space-y-5">
      <section className={section}><div className="flex items-center gap-2"><Wifi size={18}/><h2 className="text-lg font-semibold">{t("propertyGuide.wifi")}</h2></div><p className="mt-1 text-xs text-[var(--muted)]">{t("propertyGuide.wifiPrivacy")}</p><div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold">{t("propertyGuide.networkName")}<input className={field+" mt-2"} maxLength={80} value={guide.wifi.networkName} onChange={event=>update("wifi",{...guide.wifi,networkName:event.target.value})}/></label><label className="text-xs font-semibold">{t("propertyGuide.password")}<input type="password" autoComplete="new-password" className={field+" mt-2"} maxLength={120} value={guide.wifi.password} onChange={event=>update("wifi",{...guide.wifi,password:event.target.value})}/></label></div><label className="mt-3 block text-xs font-semibold">{t("propertyGuide.wifiInstructions")}<textarea className={area+" mt-2"} maxLength={300} value={guide.wifi.instructions} onChange={event=>update("wifi",{...guide.wifi,instructions:event.target.value})}/></label></section>
      <section className={section}><div className="flex items-center gap-2"><Clock3 size={18}/><h2 className="text-lg font-semibold">{t("propertyGuide.arrival")}</h2></div><label className="mt-4 block text-xs font-semibold">{t("propertyGuide.arrivalInstructions")}<textarea className={area+" mt-2"} maxLength={2000} value={guide.arrivalInstructions} onChange={event=>update("arrivalInstructions",event.target.value)}/></label><div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold">{t("propertyGuide.emergencyContact")}<input className={field+" mt-2"} maxLength={80} value={guide.emergencyContact.label} onChange={event=>update("emergencyContact",{...guide.emergencyContact,label:event.target.value})}/></label><label className="text-xs font-semibold">{t("propertyGuide.phone")}<input className={field+" mt-2"} maxLength={40} value={guide.emergencyContact.phone} onChange={event=>update("emergencyContact",{...guide.emergencyContact,phone:event.target.value})}/></label></div></section>
      <section className={section}><div className="flex items-center gap-2"><ShieldCheck size={18}/><h2 className="text-lg font-semibold">{t("propertyGuide.rules")}</h2></div><label className="mt-4 block text-xs font-semibold">{t("propertyGuide.houseRules")}<textarea className={area+" mt-2"} maxLength={3000} value={guide.houseRules} onChange={event=>update("houseRules",event.target.value)}/></label><label className="mt-3 block text-xs font-semibold">{t("propertyGuide.checkout")}<textarea className={area+" mt-2"} maxLength={2000} value={guide.checkoutInstructions} onChange={event=>update("checkoutInstructions",event.target.value)}/></label></section>
      <section className={section}><div className="flex items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">{t("propertyGuide.facilities")}</h2><p className="text-xs text-[var(--muted)]">{t("propertyGuide.facilitiesHint")}</p></div><button type="button" disabled={guide.facilities.length>=20} onClick={()=>update("facilities",[...guide.facilities,{name:"",hours:"",details:""}])} className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-semibold disabled:opacity-40"><Plus size={14}/>{t("propertyGuide.add")}</button></div>{guide.facilities.map((item,index)=><div key={index} className="mt-4 grid gap-2 rounded-xl border border-[var(--border)] p-3 sm:grid-cols-[1fr_1fr_auto]"><input aria-label={t("propertyGuide.facilityName")} placeholder={t("propertyGuide.facilityName")} className={field} maxLength={80} value={item.name} onChange={event=>update("facilities",guide.facilities.map((row,i)=>i===index?{...row,name:event.target.value}:row))}/><input aria-label={t("propertyGuide.hours")} placeholder={t("propertyGuide.hours")} className={field} maxLength={80} value={item.hours} onChange={event=>update("facilities",guide.facilities.map((row,i)=>i===index?{...row,hours:event.target.value}:row))}/><button type="button" aria-label={t("propertyGuide.remove")} onClick={()=>update("facilities",guide.facilities.filter((_,i)=>i!==index))} className="rounded-lg border border-[var(--border)] p-2"><Trash2 size={16}/></button><textarea aria-label={t("propertyGuide.details")} placeholder={t("propertyGuide.details")} className={area+" sm:col-span-3"} maxLength={300} value={item.details} onChange={event=>update("facilities",guide.facilities.map((row,i)=>i===index?{...row,details:event.target.value}:row))}/></div>)}</section>
      <section className={section}><div className="flex items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">{t("propertyGuide.localGuide")}</h2><p className="text-xs text-[var(--muted)]">{t("propertyGuide.localGuideHint")}</p></div><button type="button" disabled={guide.localRecommendations.length>=20} onClick={()=>update("localRecommendations",[...guide.localRecommendations,{name:"",category:"",location:"",description:""}])} className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-semibold disabled:opacity-40"><Plus size={14}/>{t("propertyGuide.add")}</button></div>{guide.localRecommendations.map((item,index)=><div key={index} className="mt-4 grid gap-2 rounded-xl border border-[var(--border)] p-3 sm:grid-cols-2"><input aria-label={t("propertyGuide.placeName")} placeholder={t("propertyGuide.placeName")} className={field} maxLength={100} value={item.name} onChange={event=>update("localRecommendations",guide.localRecommendations.map((row,i)=>i===index?{...row,name:event.target.value}:row))}/><input aria-label={t("propertyGuide.category")} placeholder={t("propertyGuide.category")} className={field} maxLength={60} value={item.category} onChange={event=>update("localRecommendations",guide.localRecommendations.map((row,i)=>i===index?{...row,category:event.target.value}:row))}/><input aria-label={t("propertyGuide.location")} placeholder={t("propertyGuide.location")} className={field} maxLength={160} value={item.location} onChange={event=>update("localRecommendations",guide.localRecommendations.map((row,i)=>i===index?{...row,location:event.target.value}:row))}/><button type="button" aria-label={t("propertyGuide.remove")} onClick={()=>update("localRecommendations",guide.localRecommendations.filter((_,i)=>i!==index))} className="justify-self-end rounded-lg border border-[var(--border)] p-2"><Trash2 size={16}/></button><textarea aria-label={t("propertyGuide.descriptionField")} placeholder={t("propertyGuide.descriptionField")} className={area+" sm:col-span-2"} maxLength={500} value={item.description} onChange={event=>update("localRecommendations",guide.localRecommendations.map((row,i)=>i===index?{...row,description:event.target.value}:row))}/></div>)}</section>
      <button type="submit" disabled={saving||!base} className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-strong)] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{saving?<Loader2 size={16} className="animate-spin"/>:<Save size={16}/>} {saving?t("propertyGuide.saving"):t("propertyGuide.save")}</button>
    </form>
  </main>;
}
