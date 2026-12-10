"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import RoomPhotoManager from "@/components/RoomPhotoManager";
import { BedDouble, Building2, DoorOpen, Loader2, Plus, RefreshCw, Sparkles } from "lucide-react";

type ApiBody<T> = { data?: T; error?: { message?: string } };
type Membership = { id: string; role: string; tenant: { name: string; slug: string } };
type Property = { _id: string; name: string; slug: string; currency: string };
type RoomType = { _id: string; name: string; slug: string; description?: string; images?: string[]; currency: string; baseNightlyRate: number; inventoryCount: number; maxAdults: number; maxChildren: number; status: string };
type PhysicalRoom = { _id: string; roomTypeId: string; roomNumber: string; floor?: string; status: string };
const field = "mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 text-sm text-[var(--foreground)] outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15";
const managers = ["tenant_owner", "property_manager"];
async function readJson<T>(response: Response): Promise<T> {
  const body = await response.json() as ApiBody<T>;
  if (!response.ok) throw new Error(body.error?.message || "The request could not be completed.");
  return body.data as T;
}
const slugify = (value: string) => value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);

export default function RoomsWorkspacePage() {
  const { status } = useSession();
  const router = useRouter();
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [tenantSlug, setTenantSlug] = useState("");
  const [propertySlug, setPropertySlug] = useState("");
  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [physicalRooms, setPhysicalRooms] = useState<PhysicalRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [rate, setRate] = useState("10000");
  const [capacity, setCapacity] = useState("1");
  const [adults, setAdults] = useState("2");
  const [children, setChildren] = useState("0");
  const [roomTypeId, setRoomTypeId] = useState("");
  const [roomNumber, setRoomNumber] = useState("");
  const [floor, setFloor] = useState("");

  const membership = useMemo(() => memberships.find(item => item.tenant.slug === tenantSlug), [memberships, tenantSlug]);
  const canManage = managers.includes(membership?.role ?? "");
  const base = tenantSlug && propertySlug ? `/api/tenants/${encodeURIComponent(tenantSlug)}/properties/${encodeURIComponent(propertySlug)}` : "";

  const loadRooms = useCallback(async () => {
    if (!base) return;
    const [typesResponse, physicalResponse] = await Promise.all([
      fetch(`${base}/room-types`, { cache: "no-store" }),
      fetch(`${base}/physical-rooms`, { cache: "no-store" }),
    ]);
    const [types, physical] = await Promise.all([readJson<RoomType[]>(typesResponse), readJson<PhysicalRoom[]>(physicalResponse)]);
    setRoomTypes(Array.isArray(types) ? types : []);
    setPhysicalRooms(Array.isArray(physical) ? physical : []);
  }, [base]);

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login?callbackUrl=/workspace/rooms");
    if (status !== "authenticated") return;
    let active = true;
    void (async () => {
      try {
        const response = await fetch("/api/tenants", { cache: "no-store" });
        const data = await readJson<Membership[]>(response);
        if (active) setMemberships(Array.isArray(data) ? data : []);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load workspaces.");
      } finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [status, router]);

  useEffect(() => {
    if (!tenantSlug) return;
    let active = true;
    void (async () => {
      try {
        const response = await fetch(`/api/tenants/${encodeURIComponent(tenantSlug)}/properties`, { cache: "no-store" });
        const data = await readJson<Property[]>(response);
        if (active) {
          const items = Array.isArray(data) ? data : [];
          setProperties(items);
          const nextSlug = items[0]?.slug ?? "";
          setPropertySlug(nextSlug);
          setLoading(Boolean(nextSlug));
        }
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Unable to load properties."); }
    })();
    return () => { active = false; };
  }, [tenantSlug]);

  useEffect(() => {
    if (!base) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void loadRooms().catch(cause => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load rooms."); }).finally(() => { if (active) setLoading(false); });
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [base, loadRooms]);

  async function createRoomType(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!base || saving) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch(`${base}/room-types`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        name: name.trim(), slug, description: description.trim(), currency: properties.find(item => item.slug === propertySlug)?.currency ?? "PKR",
        baseNightlyRate: Number(rate), inventoryCount: Number(capacity), maxAdults: Number(adults), maxChildren: Number(children),
      }) });
      await readJson<RoomType>(response);
      setName(""); setSlug(""); setDescription(""); setRate("10000"); setCapacity("1"); setAdults("2"); setChildren("0");
      await loadRooms(); setNotice("Room type created successfully.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to create room type."); }
    finally { setSaving(false); }
  }

  async function createPhysicalRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!base || saving) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch(`${base}/physical-rooms`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ roomTypeId, roomNumber: roomNumber.trim(), floor: floor.trim() }) });
      await readJson<PhysicalRoom>(response);
      setRoomNumber(""); setFloor(""); await loadRooms(); setNotice("Physical room added successfully.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to add physical room."); }
    finally { setSaving(false); }
  }

  if (status === "loading" || loading && memberships.length === 0) return <div className="flex min-h-64 items-center justify-center text-sm text-[var(--muted)]"><Loader2 className="mr-2 animate-spin" />Loading room workspace…</div>;

  return <div className="mx-auto max-w-7xl space-y-7">
    <header className="relative overflow-hidden rounded-[2rem] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[var(--shadow-soft)] sm:p-9">
      <div className="pointer-events-none absolute -right-12 -top-24 h-72 w-72 rounded-full bg-[var(--accent)]/10 blur-3xl" />
      <div className="relative flex flex-wrap items-start justify-between gap-5">
        <div><p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]"><Sparkles size={14}/> Property setup</p><h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Rooms & accommodation</h1><p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--muted)]">Create the room categories guests can book, then register the actual room numbers your team operates.</p></div>
        <Link href="/workspace/inventory" className="rounded-xl border border-[var(--border)] px-4 py-2.5 text-sm font-semibold transition hover:border-[var(--accent)]">Inventory & rates ↗</Link>
      </div>
    </header>

    {error && <div role="alert" className="rounded-xl border border-rose-300/50 bg-rose-50 p-4 text-sm text-rose-800 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>}
    {notice && <div role="status" className="rounded-xl border border-emerald-300/50 bg-emerald-50 p-4 text-sm text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">{notice}</div>}

    <section className="grid gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:grid-cols-2">
      <label className="text-sm font-semibold">Organization<select className={field} value={tenantSlug} onChange={event => { setProperties([]); setRoomTypes([]); setPhysicalRooms([]); setLoading(false); setError(""); setTenantSlug(event.target.value); setPropertySlug(""); }}><option value="">Select organization</option>{memberships.map(item => <option key={item.id} value={item.tenant.slug}>{item.tenant.name}</option>)}</select></label>
      <label className="text-sm font-semibold">Property<select className={field} value={propertySlug} onChange={event => { setRoomTypes([]); setPhysicalRooms([]); setLoading(true); setError(""); setPropertySlug(event.target.value); }}><option value="">Select property</option>{properties.map(item => <option key={item._id} value={item.slug}>{item.name}</option>)}</select></label>
    </section>

    {!tenantSlug || !propertySlug ? <div className="rounded-2xl border border-dashed border-[var(--border)] p-12 text-center"><Building2 className="mx-auto text-[var(--muted)]" size={30}/><h2 className="mt-3 font-semibold">Choose a property to manage its rooms</h2><p className="mt-1 text-sm text-[var(--muted)]">Your room inventory is isolated by organization and property.</p><Link href="/workspace/setup" className="mt-4 inline-flex text-sm font-semibold text-[var(--accent-strong)]">Set up a property <span aria-hidden>→</span></Link></div> : <>
      <div className="grid gap-3 sm:grid-cols-3">
        {[{label:"Room categories",value:roomTypes.length,icon:BedDouble},{label:"Physical rooms",value:physicalRooms.length,icon:DoorOpen},{label:"Available capacity",value:roomTypes.reduce((sum,item)=>sum+item.inventoryCount,0),icon:Building2}].map(item => <div key={item.label} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><item.icon className="text-[var(--accent-strong)]" size={20}/><p className="mt-4 text-3xl font-semibold tabular-nums">{item.value}</p><p className="mt-1 text-sm text-[var(--muted)]">{item.label}</p></div>)}
      </div>
      {canManage ? <div className="grid gap-5 xl:grid-cols-2">
        <form onSubmit={createRoomType} className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
          <div><p className="text-xs font-bold uppercase tracking-[.16em] text-[var(--accent-strong)]">01 · Sellable inventory</p><h2 className="mt-2 text-xl font-semibold">Create room category</h2><p className="mt-1 text-sm text-[var(--muted)]">Examples: Deluxe King, Twin Room, Family Suite.</p></div>
          <label className="block text-sm font-medium">Room category name<input required minLength={2} maxLength={120} className={field} value={name} onChange={event => {setName(event.target.value);setSlug(slugify(event.target.value));}} placeholder="Deluxe King Room"/></label>
          <label className="block text-sm font-medium">Public URL slug<input required pattern="[a-z0-9]+(-[a-z0-9]+)*" className={field} value={slug} onChange={event => setSlug(event.target.value.toLowerCase())} placeholder="deluxe-king-room"/></label>
          <label className="block text-sm font-medium">Description<textarea maxLength={5000} rows={3} className={field} value={description} onChange={event => setDescription(event.target.value)} placeholder="Describe the room and its key features."/></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium">Base nightly rate<input required type="number" min="0" step="0.01" className={field} value={rate} onChange={event => setRate(event.target.value)}/></label>
            <label className="text-sm font-medium">Inventory capacity<input required type="number" min="0" max="10000" className={field} value={capacity} onChange={event => setCapacity(event.target.value)}/></label>
            <label className="text-sm font-medium">Maximum adults<input required type="number" min="1" max="30" className={field} value={adults} onChange={event => setAdults(event.target.value)}/></label>
            <label className="text-sm font-medium">Maximum children<input required type="number" min="0" max="30" className={field} value={children} onChange={event => setChildren(event.target.value)}/></label>
          </div>
          <button disabled={saving} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-strong)] px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"><Plus size={16}/>{saving ? "Creating…" : "Create room category"}</button>
        </form>

        <form onSubmit={createPhysicalRoom} className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
          <div><p className="text-xs font-bold uppercase tracking-[.16em] text-[var(--accent-strong)]">02 · Property floor plan</p><h2 className="mt-2 text-xl font-semibold">Register a physical room</h2><p className="mt-1 text-sm text-[var(--muted)]">Add real room numbers and link each one to a room category.</p></div>
          <label className="block text-sm font-medium">Room category<select required className={field} value={roomTypeId} onChange={event => setRoomTypeId(event.target.value)}><option value="">Choose category</option>{roomTypes.map(item => <option key={item._id} value={item._id}>{item.name}</option>)}</select></label>
          <label className="block text-sm font-medium">Room number<input required maxLength={24} className={field} value={roomNumber} onChange={event => setRoomNumber(event.target.value)} placeholder="e.g. 204 or Villa-A"/></label>
          <label className="block text-sm font-medium">Floor / wing<input maxLength={24} className={field} value={floor} onChange={event => setFloor(event.target.value)} placeholder="e.g. Level 2 · East Wing"/></label>
          <div className="rounded-xl bg-[var(--surface-muted)] p-4 text-sm text-[var(--muted)]">Each room number must be unique within this property. Room status starts as Ready and can be managed through operations.</div>
          <button disabled={saving || !roomTypes.length} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-strong)] px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"><Plus size={16}/>{saving ? "Saving…" : "Add physical room"}</button>
        </form>
      </div> : <div className="rounded-xl border border-amber-300/50 bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">Your membership can view rooms. A tenant owner or property manager is required to create inventory.</div>}

      <section className="grid gap-5 xl:grid-cols-2">
        <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
          <div className="flex items-center justify-between border-b border-[var(--border)] p-5"><div><h2 className="font-semibold">Room categories</h2><p className="mt-1 text-xs text-[var(--muted)]">Guest-facing room inventory</p></div><span className="rounded-full bg-[var(--surface-muted)] px-3 py-1 text-xs font-semibold">{roomTypes.length}</span></div>
          {loading ? <p className="p-6 text-sm text-[var(--muted)]">Loading…</p> : roomTypes.length ? <div className="divide-y divide-[var(--border)]">{roomTypes.map(item => <article key={item._id} className="flex flex-wrap items-center justify-between gap-3 p-5"><div><h3 className="font-semibold">{item.name}</h3><p className="mt-1 text-xs text-[var(--muted)]">{item.maxAdults} adults · {item.maxChildren} children · {item.inventoryCount} units</p><RoomPhotoManager base={base} roomTypeId={item._id} initialImages={item.images ?? []} onSaved={images => setRoomTypes(current => current.map(room => room._id === item._id ? { ...room, images } : room))}/></div><p className="text-sm font-semibold tabular-nums">{item.currency} {item.baseNightlyRate.toLocaleString()}</p></article>)}</div> : <p className="p-6 text-sm text-[var(--muted)]">No room categories yet. Create your first category above.</p>}
        </div>
        <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
          <div className="flex items-center justify-between border-b border-[var(--border)] p-5"><div><h2 className="font-semibold">Physical rooms</h2><p className="mt-1 text-xs text-[var(--muted)]">Real room numbers and readiness</p></div><span className="rounded-full bg-[var(--surface-muted)] px-3 py-1 text-xs font-semibold">{physicalRooms.length}</span></div>
          {loading ? <p className="p-6 text-sm text-[var(--muted)]">Loading…</p> : physicalRooms.length ? <div className="divide-y divide-[var(--border)]">{physicalRooms.map(item => <article key={item._id} className="flex items-center justify-between gap-3 p-5"><div><h3 className="font-semibold">{item.roomNumber}</h3><p className="mt-1 text-xs text-[var(--muted)]">{roomTypes.find(type => type._id === item.roomTypeId)?.name ?? "Room category"}{item.floor ? ` · ${item.floor}` : ""}</p></div><span className="rounded-full bg-[var(--surface-muted)] px-3 py-1 text-xs font-semibold capitalize">{item.status.replaceAll("_", " ")}</span></article>)}</div> : <p className="p-6 text-sm text-[var(--muted)]">No physical rooms registered yet. Add your first room above.</p>}
        </div>
      </section>
      <div className="flex justify-end"><button type="button" onClick={() => {setLoading(true);void loadRooms().catch(cause => setError(cause instanceof Error ? cause.message : "Refresh failed.")).finally(() => setLoading(false));}} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] px-4 py-2.5 text-sm font-semibold"><RefreshCw size={15}/>Refresh rooms</button></div>
    </>}
  </div>;
}
