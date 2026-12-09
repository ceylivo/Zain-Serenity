"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Download, Loader2, Plus, RefreshCw, Wallet } from "lucide-react";
import { getCurrentUtcDateKey } from "@/lib/dateWindows";
import { getDateKeyInTimeZone } from "@/lib/propertyTime";

type Tenant = { id: string; role: string; tenant: { name: string; slug: string } };
type Property = { _id: string; name: string; slug: string; currency?: string; timezone?: string };
type Entry = { _id: string; entryType: string; category: string; description: string; amount: number; currency: string; occurredAt: string; paymentMethod?: string };
type Close = { _id: string; shiftDate: string; shiftLabel: string; currency: string; openingFloat: number; cashIn: number; cashOut: number; expectedClosing: number; countedClosing: number; variance: number };
type FinanceTotal = { _id: { currency: string; entryType: string }; total: number; count: number };

export default function WorkspaceFinancePage() {
  const { status } = useSession();
  const router = useRouter();
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [tenantSlug, setTenantSlug] = useState("");
  const [properties, setProperties] = useState<Property[]>([]);
  const [propertySlug, setPropertySlug] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [financeTotals, setFinanceTotals] = useState<FinanceTotal[]>([]);
  const [financeTotalCount, setFinanceTotalCount] = useState(0);
  const [financePage, setFinancePage] = useState(1);
  const [financePages, setFinancePages] = useState(0);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [filterEntryType, setFilterEntryType] = useState("");
  const [filterCurrency, setFilterCurrency] = useState("");
  const [closes, setCloses] = useState<Close[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [entryType, setEntryType] = useState("expense");
  const [category, setCategory] = useState("Operations");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("PKR");
  const [shiftDate, setShiftDate] = useState(getCurrentUtcDateKey);
  const [shiftLabel, setShiftLabel] = useState("Evening shift");
  const [openingFloat, setOpeningFloat] = useState("");
  const [countedClosing, setCountedClosing] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (status === "unauthenticated") { router.replace("/login?callbackUrl=/workspace/finance"); return; }
    if (status !== "authenticated") return;
    const controller = new AbortController();
    void fetch("/api/tenants", { cache: "no-store", signal: controller.signal }).then(async response => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || "Workspaces could not be loaded.");
      const items = (body.data || []) as Tenant[];
      setTenants(items);
      if (items[0]) setTenantSlug(items[0].tenant.slug);
    }).catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not load workspaces."); });
    return () => controller.abort();
  }, [status, router]);

  useEffect(() => {
    if (!tenantSlug) return;
    const controller = new AbortController();
    void fetch("/api/tenants/" + encodeURIComponent(tenantSlug) + "/properties", { cache: "no-store", signal: controller.signal }).then(async response => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || "Properties could not be loaded.");
      const items = (body.data || []) as Property[];
      setProperties(items);
      if (items[0]) { setPropertySlug(items[0].slug); if (items[0].currency) setCurrency(items[0].currency); setShiftDate(getDateKeyInTimeZone(new Date(), items[0].timezone || "UTC")); }
    }).catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not load properties."); });
    return () => controller.abort();
  }, [tenantSlug]);

  const base = useMemo(() => tenantSlug && propertySlug ? "/api/tenants/" + encodeURIComponent(tenantSlug) + "/properties/" + encodeURIComponent(propertySlug) : "", [tenantSlug, propertySlug]);
  const financeUrl = useMemo(() => {
    if (!base) return "";
    const params = new URLSearchParams({ page: String(financePage), limit: "50" });
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    if (filterEntryType) params.set("entryType", filterEntryType);
    if (filterCurrency) params.set("currency", filterCurrency);
    return base + "/finance?" + params.toString();
  }, [base, financePage, fromDate, toDate, filterEntryType, filterCurrency]);
  const exportUrl = useMemo(() => {
    if (!base) return "";
    const params = new URLSearchParams({ format: "csv" });
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    if (filterEntryType) params.set("entryType", filterEntryType);
    if (filterCurrency) params.set("currency", filterCurrency);
    return base + "/finance?" + params.toString();
  }, [base, fromDate, toDate, filterEntryType, filterCurrency]);
  const refresh = async () => {
    if (!financeUrl) return;
    setBusy(true); setError("");
    try {
      const [f, c] = await Promise.all([fetch(financeUrl, { cache: "no-store" }), fetch(base + "/cashier-close", { cache: "no-store" })]);
      const [fb, cb] = await Promise.all([f.json(), c.json()]);
      if (!f.ok || !c.ok) throw new Error("Financial records are unavailable for this property.");
      setEntries((fb.data?.entries || []) as Entry[]);
      setFinanceTotals((fb.data?.totals || []) as FinanceTotal[]);
      setFinanceTotalCount(Number(fb.data?.pagination?.total ?? 0));
      setFinancePages(Number(fb.data?.pagination?.pages ?? 0));
      setCloses((cb.data || []) as Close[]);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Financial data could not be loaded."); }
    finally { setBusy(false); }
  };
  useEffect(() => {
    if (!financeUrl) return;
    const controller = new AbortController();
    void Promise.resolve().then(async () => {
      if (controller.signal.aborted) return;
      setBusy(true); setError("");
      try {
        const [f, c] = await Promise.all([
          fetch(financeUrl, { cache: "no-store", signal: controller.signal }),
          fetch(base + "/cashier-close", { cache: "no-store", signal: controller.signal }),
        ]);
        const [fb, cb] = await Promise.all([f.json(), c.json()]);
        if (!f.ok || !c.ok) throw new Error("Financial records are unavailable for this property.");
        if (!controller.signal.aborted) { setEntries((fb.data?.entries || []) as Entry[]); setFinanceTotals((fb.data?.totals || []) as FinanceTotal[]); setFinanceTotalCount(Number(fb.data?.pagination?.total ?? 0)); setFinancePages(Number(fb.data?.pagination?.pages ?? 0)); setCloses((cb.data || []) as Close[]); }
      } catch (cause) { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Financial data could not be loaded."); }
      finally { if (!controller.signal.aborted) setBusy(false); }
    });
    return () => controller.abort();
  }, [base, financeUrl]);

  const submitEntry = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!base) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(base + "/finance", { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify({ entryType, category, description, amount: Number(amount), currency }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || "The entry could not be recorded.");
      setDescription(""); setAmount(""); await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The entry could not be recorded."); }
    finally { setBusy(false); }
  };
  const submitClose = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!base) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(base + "/cashier-close", { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify({ shiftDate, shiftLabel, currency, openingFloat: Number(openingFloat), countedClosing: Number(countedClosing), notes }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || "The cashier close could not be saved.");
      setOpeningFloat(""); setCountedClosing(""); setNotes(""); await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The cashier close could not be saved."); }
    finally { setBusy(false); }
  };
  const currencyStep = currency === "JPY" ? "1" : currency === "KWD" ? "0.001" : "0.01";
  const filterCurrencies = Array.from(new Set([
    "PKR", "USD", "JPY", "KWD", "EUR", "GBP", "AED", "SAR", "INR", "CAD", "AUD", "CHF",
    properties.find(item => item.slug === propertySlug)?.currency,
    ...entries.map(item => item.currency),
  ].filter((value): value is string => Boolean(value)))).sort();

  return <main className="mx-auto max-w-[1400px] space-y-8" data-workspace-canvas>
    <header className="flex flex-col justify-between gap-4 md:flex-row md:items-end"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]">Business finance</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Finance & cashbook</h1><p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--muted)]">Record manual income, expenses and cash movements, close cashier shifts against property-local cash activity, and export a currency-separated ledger.</p></div><div className="flex gap-2"><a href={exportUrl || undefined} aria-disabled={!exportUrl} tabIndex={exportUrl ? 0 : -1} className={"inline-flex items-center gap-2 rounded-xl border border-[var(--border)] px-4 py-3 text-sm font-semibold "+(!exportUrl?"pointer-events-none opacity-50":"")}><Download size={16}/> Export filtered CSV</a><button type="button" onClick={() => void refresh()} disabled={busy || !base} className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] px-4 py-3 text-sm font-semibold disabled:opacity-50"><RefreshCw size={16} className={busy ? "animate-spin" : ""}/> Refresh</button></div></header>
    <section className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-[var(--muted)]">Workspace<select value={tenantSlug} onChange={event => { setTenantSlug(event.target.value); setPropertySlug(""); setProperties([]); setEntries([]); setFinanceTotals([]); setFinanceTotalCount(0); setFinancePages(0); setCloses([]); setBusy(false); setFinancePage(1); }} className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm text-[var(--foreground)]">{tenants.map(item => <option key={item.id} value={item.tenant.slug}>{item.tenant.name}</option>)}</select></label><label className="text-xs font-semibold text-[var(--muted)]">Property<select value={propertySlug} onChange={event => { setPropertySlug(event.target.value); const selectedProperty = properties.find(item => item.slug === event.target.value); if (selectedProperty?.currency) setCurrency(selectedProperty.currency); if (selectedProperty?.timezone) setShiftDate(getDateKeyInTimeZone(new Date(), selectedProperty.timezone)); setEntries([]); setFinanceTotals([]); setFinanceTotalCount(0); setFinancePages(0); setCloses([]); setBusy(false); setFinancePage(1); }} className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm text-[var(--foreground)]">{properties.map(item => <option key={item._id} value={item.slug}>{item.name}</option>)}</select></label></section>
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"><div className="flex flex-wrap items-end gap-3"><label className="text-xs font-semibold text-[var(--muted)]">From date<input type="date" value={fromDate} onChange={event => { setFromDate(event.target.value); setFinancePage(1); }} className="mt-1.5 block rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--foreground)]"/></label><label className="text-xs font-semibold text-[var(--muted)]">To date<input type="date" value={toDate} onChange={event => { setToDate(event.target.value); setFinancePage(1); }} className="mt-1.5 block rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--foreground)]"/></label><label className="text-xs font-semibold text-[var(--muted)]">Entry type<select value={filterEntryType} onChange={event => { setFilterEntryType(event.target.value); setFinancePage(1); }} className="mt-1.5 block rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--foreground)]"><option value="">All types</option><option value="income">Income</option><option value="expense">Expense</option><option value="cash_in">Cash received</option><option value="cash_out">Cash paid out</option></select></label><label className="text-xs font-semibold text-[var(--muted)]">Currency<select value={filterCurrency} onChange={event => { setFilterCurrency(event.target.value); setFinancePage(1); }} className="mt-1.5 block rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--foreground)]"><option value="">All currencies</option>{filterCurrencies.map(value=><option key={value} value={value}>{value}</option>)}</select></label><button type="button" onClick={() => { setFromDate(""); setToDate(""); setFilterEntryType(""); setFilterCurrency(""); setFinancePage(1); }} className="rounded-lg border border-[var(--border)] px-4 py-2.5 text-xs font-semibold">Clear filters</button><p className="ml-auto text-xs text-[var(--muted)]">{financeTotalCount.toLocaleString()} matching entries · property timezone</p></div>{financeTotals.length ? <div className="mt-4 flex flex-wrap gap-2">{financeTotals.map(item=><span key={item._id.currency+"-"+item._id.entryType} className="rounded-full bg-[var(--surface-muted)] px-3 py-1.5 text-xs text-[var(--muted)]">{item._id.entryType.replace("_"," ")} · {item._id.currency} {item.total.toLocaleString()} ({item.count})</span>)}</div> : null}</section>
    {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/5 px-4 py-3 text-sm text-red-600">{error}</p>}
    {busy && !entries.length && <div className="flex items-center gap-2 py-12 text-sm text-[var(--muted)]"><Loader2 size={18} className="animate-spin"/>Loading financial records…</div>}
    <section className="grid gap-5 xl:grid-cols-2">
      <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7"><div className="flex items-center gap-2"><Wallet size={18}/><h2 className="font-semibold">Cashbook & expenses</h2></div><p className="mt-1 text-xs text-[var(--muted)]">Append-only records. Corrections are handled as new records, never by editing history.</p><form onSubmit={submitEntry} className="mt-5 grid gap-3 sm:grid-cols-2"><select value={entryType} onChange={event => setEntryType(event.target.value)} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm"><option value="expense">Expense</option><option value="income">Other income</option><option value="cash_in">Cash received</option><option value="cash_out">Cash paid out</option></select><input value={category} onChange={event => setCategory(event.target.value)} required minLength={2} maxLength={60} aria-label="Category" placeholder="Category" className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm"/><input value={description} onChange={event => setDescription(event.target.value)} required minLength={2} maxLength={500} aria-label="Description" placeholder="Description" className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm sm:col-span-2"/><input type="number" value={amount} onChange={event => setAmount(event.target.value)} required min={currency === "JPY" ? "1" : currencyStep} step={currencyStep} max="1000000000" aria-label="Amount" placeholder="Amount" className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm"/><select value={currency} onChange={event => setCurrency(event.target.value)} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm"><option>PKR</option><option>USD</option><option>JPY</option><option>KWD</option></select><button disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--action-bg)] px-4 py-3 text-sm font-semibold text-[var(--action-fg)] disabled:opacity-50 sm:col-span-2"><Plus size={16}/> Record entry</button></form><div className="mt-5 space-y-2">{entries.map(entry => <div key={entry._id} className="flex items-center justify-between gap-3 border-t border-[var(--border)] pt-3 text-sm"><div className="min-w-0"><p className="truncate font-medium">{entry.category} · {entry.description}</p><p className="text-xs text-[var(--muted)]">{entry.entryType} · {new Date(entry.occurredAt).toLocaleDateString()}</p></div><p className="shrink-0 font-semibold tabular-nums">{entry.currency} {entry.amount.toLocaleString()}</p></div>)}</div><div className="mt-4 flex items-center justify-between gap-3 border-t border-[var(--border)] pt-4 text-xs text-[var(--muted)]"><span>Page {financePage} of {Math.max(financePages,1)}</span><div className="flex gap-2"><button type="button" disabled={busy||financePage<=1} onClick={()=>setFinancePage(value=>Math.max(1,value-1))} className="rounded-lg border border-[var(--border)] px-3 py-2 disabled:opacity-40">Previous</button><button type="button" disabled={busy||financePage>=financePages} onClick={()=>setFinancePage(value=>Math.min(financePages,value+1))} className="rounded-lg border border-[var(--border)] px-3 py-2 disabled:opacity-40">Next</button></div></div></article>
      <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7"><h2 className="font-semibold">Daily cashier closing</h2><p className="mt-1 text-xs leading-6 text-[var(--muted)]">Expected cash is calculated from recorded cash-in and cash-out entries plus succeeded cash-on-arrival payments for the property-local day. Do not also record the same cash-on-arrival collection as a manual cash-in entry. Variance is shown, never silently adjusted.</p><form onSubmit={submitClose} className="mt-5 grid gap-3 sm:grid-cols-2"><label className="text-xs text-[var(--muted)]">Shift date<input type="date" value={shiftDate} onChange={event => setShiftDate(event.target.value)} required className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm"/></label><label className="text-xs text-[var(--muted)]">Shift label<input value={shiftLabel} onChange={event => setShiftLabel(event.target.value)} required minLength={2} maxLength={60} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm"/></label><label className="text-xs text-[var(--muted)]">Opening float<input type="number" value={openingFloat} onChange={event => setOpeningFloat(event.target.value)} required min="0" step={currencyStep} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm"/></label><label className="text-xs text-[var(--muted)]">Counted closing<input type="number" value={countedClosing} onChange={event => setCountedClosing(event.target.value)} required min="0" step={currencyStep} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm"/></label><label className="text-xs text-[var(--muted)] sm:col-span-2">Notes<textarea value={notes} onChange={event => setNotes(event.target.value)} maxLength={1000} rows={2} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm"/></label><button disabled={busy} className="rounded-xl bg-[var(--action-bg)] px-4 py-3 text-sm font-semibold text-[var(--action-fg)] disabled:opacity-50 sm:col-span-2">Close cashier shift</button></form><div className="mt-5 space-y-3">{closes.map(item => <div key={item._id} className="rounded-xl border border-[var(--border)] p-4"><div className="flex flex-wrap justify-between gap-2"><p className="text-sm font-semibold">{item.shiftLabel} · {item.shiftDate} · {item.currency}</p><p className={"text-sm font-semibold tabular-nums " + (item.variance === 0 ? "" : "text-amber-600")}>Variance {item.variance.toLocaleString()}</p></div><p className="mt-2 text-xs text-[var(--muted)]">Opening {item.openingFloat.toLocaleString()} · Cash in {item.cashIn.toLocaleString()} · Cash out {item.cashOut.toLocaleString()}</p><p className="mt-1 text-xs text-[var(--muted)]">Expected {item.expectedClosing.toLocaleString()} · Counted {item.countedClosing.toLocaleString()}</p></div>)}</div></article>
    </section>
    <p className="text-xs leading-6 text-[var(--muted)]">This is an operational cashbook, not a tax-compliant accounting ledger. It does not automatically recognize booking revenue or reconcile non-cash payment providers. Keep original receipts and supporting documents.</p>
  </main>;
}
