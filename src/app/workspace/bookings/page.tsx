"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { CalendarDays, ClipboardList, Loader2, LogIn, LogOut, RefreshCw } from "lucide-react";
import ManualBookingForm from "@/components/ManualBookingForm";
import { useLocale } from "@/components/LocaleProvider";

type Membership = { id: string; role: string; tenant: { name: string; slug: string } };
type Property = { _id: string; name: string; slug: string; currency: string };
type Booking = { _id: string; userId: string; groupReference?: string; bookingSource?: "online" | "walk_in" | "phone" | "whatsapp" | "other_channel"; guestContact?: { name: string; email?: string; phone?: string }; checkIn: string; checkOut: string; guests: number; children?: number; totalPrice: number; currency?: string; status: string; paymentStatus?: string; physicalRoomId?: string | null; roomTypeId?: string; specialRequests?: string };
type Room = { _id: string; roomNumber: string; roomTypeId: string; status: string };
type Api<T> = { data?: T; error?: { message?: string }; pagination?: { page: number; limit: number; total: number; pages: number } };
const roles = ["tenant_owner", "property_manager", "booking_manager", "receptionist"];
const input = "rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800";
const date = (value: string) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value));
const label = (value?: string) => (value || "unknown").replaceAll("_", " ");

export default function BookingOperationsPage() {
  const { status } = useSession();
  const router = useRouter();
  const { t } = useLocale();
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [tenantSlug, setTenantSlug] = useState("");
  const [propertySlug, setPropertySlug] = useState("");
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [bookingPage, setBookingPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [bookingSearch, setBookingSearch] = useState("");
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, pages: 0 });
  const [rooms, setRooms] = useState<Room[]>([]);
  const [assignments, setAssignments] = useState<Record<string, string>>({});
  const [selectedBookingIds, setSelectedBookingIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const membership = useMemo(() => memberships.find((item) => item.tenant.slug === tenantSlug), [memberships, tenantSlug]);
  const canOperate = roles.includes(membership?.role ?? "");
  const canManageGroups = ["tenant_owner", "property_manager", "booking_manager"].includes(membership?.role ?? "");

  const loadOperationalData = useCallback(async (tenant: string, property: string) => {
    if (!tenant || !property) return;
    const base = `/api/tenants/${encodeURIComponent(tenant)}/properties/${encodeURIComponent(property)}`;
    const params = new URLSearchParams({ page: String(bookingPage), limit: "20" });
    if (statusFilter) params.set("status", statusFilter);
    if (dateFrom) params.set("checkInFrom", dateFrom);
    if (dateTo) params.set("checkInTo", dateTo);
    if (bookingSearch.trim()) params.set("search", bookingSearch.trim());
    const [bookingResponse, roomResponse] = await Promise.all([
      fetch(`${base}/bookings?${params.toString()}`, { cache: "no-store" }),
      fetch(`${base}/physical-rooms`, { cache: "no-store" }),
    ]);
    const [bookingBody, roomBody] = await Promise.all([
      bookingResponse.json() as Promise<Api<Booking[]>>,
      roomResponse.json() as Promise<Api<Room[]>>,
    ]);
    if (!bookingResponse.ok) throw new Error(bookingBody.error?.message || "Unable to load bookings. Check your booking:read permission.");
    if (!roomResponse.ok) throw new Error(roomBody.error?.message || "Unable to load physical rooms. Check your inventory:read permission.");
    setBookings(Array.isArray(bookingBody.data) ? bookingBody.data : []);
    setPagination(bookingBody.pagination ?? { page: bookingPage, limit: 20, total: 0, pages: 0 });
    setRooms(Array.isArray(roomBody.data) ? roomBody.data : []);
  }, [bookingPage, statusFilter, dateFrom, dateTo, bookingSearch]);

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login?callbackUrl=/workspace/bookings");
    if (status !== "authenticated") return;
    let active = true;
    void (async () => {
      try {
        const response = await fetch("/api/tenants", { cache: "no-store" });
        const body = await response.json() as Api<Membership[]>;
        if (!response.ok) throw new Error(body.error?.message || "Unable to load workspaces.");
        if (active) setMemberships(Array.isArray(body.data) ? body.data : []);
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Unable to load workspaces."); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [status, router]);

  useEffect(() => {
    if (!tenantSlug) return;
    let active = true;
    void (async () => {
      try {
        const response = await fetch(`/api/tenants/${encodeURIComponent(tenantSlug)}/properties`, { cache: "no-store" });
        const body = await response.json() as Api<Property[]>;
        if (!response.ok) throw new Error(body.error?.message || "Unable to load properties.");
        if (active) setProperties(Array.isArray(body.data) ? body.data : []);
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Unable to load properties."); }
    })();
    return () => { active = false; };
  }, [tenantSlug]);

  useEffect(() => {
    if (!tenantSlug || !propertySlug) return;
    let active = true;
    void (async () => {
      try {
        const params = new URLSearchParams({ page: String(bookingPage), limit: "20" });
        if (statusFilter) params.set("status", statusFilter);
        if (dateFrom) params.set("checkInFrom", dateFrom);
        if (dateTo) params.set("checkInTo", dateTo);
        if (bookingSearch.trim()) params.set("search", bookingSearch.trim());
        const [bookingResponse, roomResponse] = await Promise.all([
          fetch(`/api/tenants/${encodeURIComponent(tenantSlug)}/properties/${encodeURIComponent(propertySlug)}/bookings?${params.toString()}`, { cache: "no-store" }),
          fetch(`/api/tenants/${encodeURIComponent(tenantSlug)}/properties/${encodeURIComponent(propertySlug)}/physical-rooms`, { cache: "no-store" }),
        ]);
        const [bookingBody, roomBody] = await Promise.all([bookingResponse.json() as Promise<Api<Booking[]>>, roomResponse.json() as Promise<Api<Room[]>>]);
        if (!bookingResponse.ok) throw new Error(bookingBody.error?.message || "Unable to load bookings.");
        if (!roomResponse.ok) throw new Error(roomBody.error?.message || "Unable to load physical rooms.");
        if (active) { setBookings(Array.isArray(bookingBody.data) ? bookingBody.data : []); setPagination(bookingBody.pagination ?? { page: bookingPage, limit: 20, total: 0, pages: 0 }); setPagination(bookingBody.pagination ?? { page: bookingPage, limit: 20, total: 0, pages: 0 }); setRooms(Array.isArray(roomBody.data) ? roomBody.data : []); }
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Unable to load operations."); }
    })();
    return () => { active = false; };
  }, [tenantSlug, propertySlug, bookingPage, statusFilter, dateFrom, dateTo, bookingSearch]);

  const createGroup = async () => {
    if (selectedBookingIds.length < 2 || busy || !tenantSlug || !propertySlug) return;
    setBusy("group"); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/tenants/${encodeURIComponent(tenantSlug)}/properties/${encodeURIComponent(propertySlug)}/booking-groups`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bookingIds: selectedBookingIds }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || t("bookingGroups.createError"));
      setSelectedBookingIds([]);
      setNotice(t("bookingGroups.created") + " " + body.data.groupReference + " · " + body.data.bookingCount + " " + t("bookingGroups.bookings"));
      await loadOperationalData(tenantSlug, propertySlug);
    } catch (cause) { setError(cause instanceof Error ? cause.message : t("bookingGroups.createError")); }
    finally { setBusy(""); }
  };

  const act = async (booking: Booking, action: "assign" | "unassign" | "confirm" | "check_in" | "check_out") => {
    setBusy(booking._id); setError(""); setNotice("");
    const base = `/api/tenants/${encodeURIComponent(tenantSlug)}/properties/${encodeURIComponent(propertySlug)}/bookings/${booking._id}`;
    try {
      let response: Response;
      if (action === "assign" || action === "unassign") {
        const physicalRoomId = assignments[booking._id];
        if (action === "assign" && !physicalRoomId) throw new Error("Select an available physical room first.");
        response = await fetch(`${base}/assign-room`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(action === "unassign" ? { action } : { action, physicalRoomId }) });
      } else {
        response = await fetch(`${base}/stay`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
      }
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || "Booking operation failed.");
      await loadOperationalData(tenantSlug, propertySlug);
      setNotice(action === "assign" ? "Physical room assigned or reassigned." : action === "unassign" ? "Physical room unassigned." : action === "confirm" ? "Booking confirmed." : action === "check_in" ? "Guest checked in." : "Guest checked out. Room moved to cleaning.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to complete booking operation."); }
    finally { setBusy(""); }
  };

  const stats = useMemo(() => ({
    arrivals: bookings.filter((item) => item.status === "confirmed").length,
    inHouse: bookings.filter((item) => item.status === "checked_in").length,
    departures: bookings.filter((item) => item.status === "checked_in").length,
    unassigned: bookings.filter((item) => ["pending", "confirmed"].includes(item.status) && !item.physicalRoomId).length,
  }), [bookings]);

  if (status === "loading" || loading && memberships.length === 0) return <main className="p-12 text-slate-600"><Loader2 className="mr-2 inline animate-spin"/>Loading booking operations…</main>;

  return <main className="min-h-screen bg-slate-50 px-4 py-10 sm:px-6"><div className="mx-auto max-w-7xl space-y-6">
    <header className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-sm font-semibold uppercase tracking-wide text-teal-700">Property operations</p><h1 className="mt-1 text-3xl font-bold text-slate-950">Booking operations</h1><p className="mt-2 text-sm text-slate-600">Assign rooms and manage guest arrivals and departures.</p></div><button onClick={() => { setBusy("refresh"); void loadOperationalData(tenantSlug, propertySlug).catch((cause) => setError(cause instanceof Error ? cause.message : "Refresh failed.")).finally(() => setBusy("")); }} disabled={!propertySlug || Boolean(busy)} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold"><RefreshCw size={15}/>Refresh</button></header>
    {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
    {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
    <section className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
      <label className="text-sm font-medium text-slate-700">Tenant<select className={input+" mt-1 block w-full"} value={tenantSlug} onChange={(event) => { setProperties([]); setPropertySlug(""); setSelectedBookingIds([]); setTenantSlug(event.target.value); }}><option value="">Choose tenant</option>{memberships.map((item) => <option key={item.id} value={item.tenant.slug}>{item.tenant.name} · {item.role.replaceAll("_"," ")}</option>)}</select></label>
      <label className="text-sm font-medium text-slate-700">Property<select className={input+" mt-1 block w-full"} value={propertySlug} onChange={(event) => { setSelectedBookingIds([]); setPropertySlug(event.target.value); }}><option value="">Choose property</option>{properties.map((item) => <option key={item._id} value={item.slug}>{item.name}</option>)}</select></label>
    </section>
    {tenantSlug && propertySlug && canOperate && <ManualBookingForm tenantSlug={tenantSlug} propertySlug={propertySlug} onCreated={() => { void loadOperationalData(tenantSlug, propertySlug).catch(cause => setError(cause instanceof Error ? cause.message : "Unable to refresh bookings.")); }} />}
    {!tenantSlug || !propertySlug ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-slate-600"><ClipboardList className="mx-auto mb-3" size={32}/>Select a tenant and property to manage bookings.</div> : <>
      <section className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
        <label className="text-sm font-medium text-slate-700">Booking reference<input className={input+" mt-1 block w-full"} placeholder="Full booking ID" value={bookingSearch} onChange={(event) => { setBookingSearch(event.target.value); setBookingPage(1); }}/></label>
        <label className="text-sm font-medium text-slate-700">Status<select className={input+" mt-1 block w-full"} value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setBookingPage(1); }}><option value="">All statuses</option>{["pending","confirmed","checked_in","checked_out","cancelled","no_show"].map((value) => <option key={value} value={value}>{label(value)}</option>)}</select></label>
        <label className="text-sm font-medium text-slate-700">Check-in from<input type="date" className={input+" mt-1 block w-full"} value={dateFrom} onChange={(event) => { setDateFrom(event.target.value); setBookingPage(1); }}/></label>
        <label className="text-sm font-medium text-slate-700">Check-in through<input type="date" min={dateFrom || undefined} className={input+" mt-1 block w-full"} value={dateTo} onChange={(event) => { setDateTo(event.target.value); setBookingPage(1); }}/></label>
        <div className="flex items-end"><button onClick={() => { setBookingSearch(""); setStatusFilter(""); setDateFrom(""); setDateTo(""); setBookingPage(1); }} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold">Clear filters</button></div>
      </section>
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Object.entries({ "Confirmed / arrivals": stats.arrivals, "Guests in house": stats.inHouse, "Departures": stats.departures, "Rooms to assign": stats.unassigned }).map(([name,value]) => <div key={name} className="rounded-2xl border border-slate-200 bg-white p-4"><p className="text-2xl font-bold text-slate-950">{value}</p><p className="mt-1 text-sm text-slate-600">{name}</p></div>)}
      </section>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 p-4"><div><h2 className="font-semibold text-slate-900">Reservations</h2><p className="text-xs text-slate-500">{pagination.total} matching reservations · page {pagination.page} of {Math.max(1, pagination.pages)}</p></div><CalendarDays className="text-teal-700"/></div>
        {!bookings.length ? <p className="p-10 text-center text-sm text-slate-500">No bookings found for this property.</p> : <>{canManageGroups && <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-indigo-50/70 p-4"><div><p className="text-sm font-semibold text-slate-900">{t("bookingGroups.title")}</p><p className="mt-1 text-xs text-slate-600">{t("bookingGroups.helper")}</p></div><div className="flex items-center gap-3"><span className="text-xs font-semibold text-slate-600">{selectedBookingIds.length} {t("bookingGroups.selected")}</span><button type="button" onClick={() => void createGroup()} disabled={selectedBookingIds.length < 2 || Boolean(busy)} className="rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40">{busy === "group" ? t("bookingGroups.creating") : t("bookingGroups.create")}</button></div></div>}
        <div className="divide-y divide-slate-100">{bookings.map((booking) => {
          const matchingRooms = rooms.filter((room) => room.roomTypeId === booking.roomTypeId && room.status === "ready" && room._id !== booking.physicalRoomId);
          const assigned = rooms.find((room) => room._id === booking.physicalRoomId);
          const allowedAssign = canOperate && ["pending","confirmed"].includes(booking.status);
          return <article key={booking._id} className="space-y-3 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3"><div className="flex items-start gap-3">{canManageGroups && !booking.groupReference && ["pending","confirmed","checked_in"].includes(booking.status) && <input type="checkbox" aria-label={t("bookingGroups.selectBooking") + " " + booking._id.slice(-8)} checked={selectedBookingIds.includes(booking._id)} disabled={Boolean(busy)} onChange={event=>setSelectedBookingIds(current=>event.target.checked?[...current,booking._id]:current.filter(id=>id!==booking._id))} className="mt-1 h-4 w-4 rounded border-slate-300"/>}<div><p className="font-semibold text-slate-950">Booking · {booking._id.slice(-8).toUpperCase()}</p>{booking.groupReference && <p className="mt-1 text-xs font-semibold text-indigo-700">{t("bookingGroups.groupReference")}: {booking.groupReference}</p>}<p className="mt-1 text-xs text-slate-500">{booking.guestContact?.name || `Guest ref ${booking.userId.slice(-8)}`} · {booking.guests} adults · {booking.children ?? 0} children · {label(booking.bookingSource || "online")}</p>{booking.guestContact?.email && <p className="mt-1 text-xs text-slate-500">{booking.guestContact.email}</p>}{booking.guestContact?.phone && <p className="mt-1 text-xs text-slate-500">{booking.guestContact.phone}</p>}</div></div><div className="flex flex-wrap gap-2"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs capitalize">{label(booking.status)}</span><span className="rounded-full bg-sky-50 px-2.5 py-1 text-xs capitalize text-sky-800">Payment: {label(booking.paymentStatus)}</span></div></div>
            <div className="grid gap-2 text-sm sm:grid-cols-3"><p className="text-slate-600">Check-in <strong className="block text-slate-900">{date(booking.checkIn)}</strong></p><p className="text-slate-600">Check-out <strong className="block text-slate-900">{date(booking.checkOut)}</strong></p><p className="text-slate-600">Total <strong className="block text-slate-900">{booking.currency ?? "PKR"} {booking.totalPrice.toLocaleString()}</strong></p></div>
            <p className="text-sm text-slate-600">Physical room: <strong className="text-slate-900">{assigned ? assigned.roomNumber : booking.physicalRoomId ? "Assigned room not in current list" : "Not assigned"}</strong></p>
            {booking.specialRequests && <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">Guest requests: {booking.specialRequests}</p>}
            {canOperate && <div className="flex flex-wrap items-center gap-2">
              {canOperate && booking.status === "pending" && <button onClick={() => void act(booking,"confirm")} disabled={Boolean(busy)} className="rounded-xl border border-teal-200 px-3 py-2 text-sm font-semibold text-teal-800 disabled:opacity-50">Confirm booking</button>}
              {allowedAssign && <><select aria-label="Select physical room" className={input} value={assignments[booking._id] ?? ""} onChange={(event) => setAssignments((current) => ({ ...current, [booking._id]: event.target.value }))}><option value="">Choose ready room</option>{matchingRooms.map((room) => <option key={room._id} value={room._id}>{room.roomNumber}</option>)}</select><button onClick={() => void act(booking,"assign")} disabled={Boolean(busy) || !assignments[booking._id]} className="rounded-xl bg-slate-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{booking.physicalRoomId ? "Reassign room" : "Assign room"}</button>{booking.physicalRoomId && <button onClick={() => void act(booking,"unassign")} disabled={Boolean(busy)} className="rounded-xl border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-700 disabled:opacity-50">Unassign room</button>}</>}
              {booking.status === "confirmed" && booking.physicalRoomId && <button onClick={() => void act(booking,"check_in")} disabled={Boolean(busy)} className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"><LogIn size={15}/>Check in</button>}
              {booking.status === "checked_in" && <button onClick={() => void act(booking,"check_out")} disabled={Boolean(busy)} className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"><LogOut size={15}/>Check out</button>}
            </div>}
          </article>;
        })}</div></>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 p-4">
          <p className="text-xs text-slate-500">Showing {pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1}–{Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total}</p>
          <div className="flex gap-2"><button onClick={() => setBookingPage((value) => Math.max(1, value - 1))} disabled={bookingPage <= 1 || Boolean(busy)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-40">Previous</button><button onClick={() => setBookingPage((value) => Math.min(pagination.pages, value + 1))} disabled={bookingPage >= pagination.pages || Boolean(busy)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-40">Next</button></div>
        </div>
      </section>
    </>}
  </div></main>;
}
