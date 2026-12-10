"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Brush, Building2, Check, Loader2, RefreshCw, Wrench } from "lucide-react";

type Membership = { id: string; role: string; tenant: { name: string; slug: string } };
type Property = { _id: string; name: string; slug: string };
type Room = { _id: string; roomNumber: string; floor?: string; status: string };
type Assignee = { id: string; name: string; email: string; role: string };
type Task = { id: string; physicalRoomId: string; title: string; description: string; status: "open" | "in_progress" | "completed" | "cancelled"; assignedTo: string | null; dueAt: string | null; completedAt: string | null; inspectionChecklist: { title: string; checked: boolean; checkedBy?: string | null; checkedAt?: string | null }[]; inspectionNotes: string; inspectionApprovedAt: string | null; statusHistory: { status: string; changedBy: string; changedAt: string }[]; createdAt: string };
type Api<T> = { data?: T; error?: { message?: string } };
const roles = ["tenant_owner", "property_manager", "housekeeping"];
const input = "mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm";
const next: Record<string, string[]> = {
  ready: ["cleaning", "maintenance", "out_of_service"],
  occupied: ["cleaning"],
  cleaning: ["ready", "maintenance", "out_of_service"],
  maintenance: ["ready", "out_of_service"],
  out_of_service: ["maintenance", "ready"],
};
const pretty = (value: string) => value.replaceAll("_", " ");

export default function HousekeepingWorkspacePage() {
  const { status } = useSession();
  const router = useRouter();
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [tenantSlug, setTenantSlug] = useState("");
  const [propertySlug, setPropertySlug] = useState("");
  const [rooms, setRooms] = useState<Room[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [assignees, setAssignees] = useState<Assignee[]>([]);
  const [taskRoomId, setTaskRoomId] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDescription, setTaskDescription] = useState("");
  const [taskAssignee, setTaskAssignee] = useState("");
  const [taskDueAt, setTaskDueAt] = useState("");
  const [inspectionNotes, setInspectionNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [taskStatusFilter, setTaskStatusFilter] = useState("all");
  const [taskSearch, setTaskSearch] = useState("");
  const [currentTime, setCurrentTime] = useState(0);
  useEffect(() => {
    const timer = window.setTimeout(() => setCurrentTime(Date.now()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  const membership = useMemo(() => memberships.find((item) => item.tenant.slug === tenantSlug), [memberships, tenantSlug]);
  const canUpdate = roles.includes(membership?.role ?? "");
  const canApprove = ["tenant_owner", "property_manager"].includes(membership?.role ?? "");

  const refresh = useCallback(async (tenant: string, property: string) => {
    if (!tenant || !property) return;
    const response = await fetch(`/api/tenants/${encodeURIComponent(tenant)}/properties/${encodeURIComponent(property)}/physical-rooms`, { cache: "no-store" });
    const body = await response.json() as Api<Room[]>;
    if (!response.ok) throw new Error(body.error?.message || "Unable to load room status.");
    setRooms(Array.isArray(body.data) ? body.data : []);
  }, []);

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login?callbackUrl=/workspace/housekeeping");
    if (status !== "authenticated") return;
    let active = true;
    void (async () => {
      try {
        const response = await fetch("/api/tenants", { cache: "no-store" });
        const body = await response.json() as Api<Membership[]>;
        if (!response.ok) throw new Error(body.error?.message || "Unable to load workspaces.");
        if (active) {
          const rows = Array.isArray(body.data) ? body.data : [];
          setMemberships(rows);
          const requestedTenant = new URLSearchParams(window.location.search).get("tenantSlug") ?? "";
          const preferred = rows.find(item => item.tenant.slug === requestedTenant) ?? rows[0];
          if (preferred) setTenantSlug(preferred.tenant.slug);
        }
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
        if (active) {
          const rows = Array.isArray(body.data) ? body.data : [];
          setProperties(rows);
          const requestedProperty = new URLSearchParams(window.location.search).get("propertySlug") ?? "";
          const preferred = rows.find(item => item.slug === requestedProperty) ?? rows[0];
          if (preferred) setPropertySlug(preferred.slug);
        }
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Unable to load properties."); }
    })();
    return () => { active = false; };
  }, [tenantSlug]);

  useEffect(() => {
    if (!tenantSlug || !propertySlug) return;
    let active = true;
    void (async () => {
      try {
        const response = await fetch(`/api/tenants/${encodeURIComponent(tenantSlug)}/properties/${encodeURIComponent(propertySlug)}/physical-rooms`, { cache: "no-store" });
        const body = await response.json() as Api<Room[]>;
        if (!response.ok) throw new Error(body.error?.message || "Unable to load housekeeping rooms.");
        if (active) setRooms(Array.isArray(body.data) ? body.data : []);
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Unable to load rooms."); }
    })();
    return () => { active = false; };
  }, [tenantSlug, propertySlug]);

  const loadTasks = useCallback(async (tenant: string, property: string) => {
    if (!tenant || !property) return;
    const response = await fetch(`/api/tenants/${encodeURIComponent(tenant)}/properties/${encodeURIComponent(property)}/housekeeping/tasks`, { cache: "no-store" });
    const body = await response.json() as Api<Task[]>;
    if (!response.ok) throw new Error(body.error?.message || "Unable to load housekeeping tasks.");
    setTasks(Array.isArray(body.data) ? body.data : []);
  }, []);

  useEffect(() => {
    if (!tenantSlug || !propertySlug) return;
    let active = true;
    void (async () => {
      try { await loadTasks(tenantSlug, propertySlug); }
      catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Unable to load housekeeping tasks."); }
    })();
    return () => { active = false; };
  }, [tenantSlug, propertySlug, loadTasks]);

  useEffect(() => {
    if (!tenantSlug || !propertySlug) return;
    let active = true;
    void (async () => {
      try {
        const response = await fetch(`/api/tenants/${encodeURIComponent(tenantSlug)}/properties/${encodeURIComponent(propertySlug)}/operations/assignees`, { cache: "no-store" });
        const body = await response.json() as Api<Assignee[]>;
        if (!response.ok) throw new Error(body.error?.message || "Unable to load staff directory.");
        if (active) setAssignees(Array.isArray(body.data) ? body.data : []);
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Unable to load staff directory."); }
    })();
    return () => { active = false; };
  }, [tenantSlug, propertySlug]);

  const createTask = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!taskRoomId || !taskTitle.trim()) return;
    setBusy("task"); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/tenants/${encodeURIComponent(tenantSlug)}/properties/${encodeURIComponent(propertySlug)}/housekeeping/tasks`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ physicalRoomId: taskRoomId, title: taskTitle, description: taskDescription,
          assignedTo: taskAssignee.trim() || undefined, dueAt: taskDueAt ? new Date(taskDueAt).toISOString() : undefined }),
      });
      const body = await response.json() as Api<Task>;
      if (!response.ok) throw new Error(body.error?.message || "Unable to create housekeeping task.");
      await loadTasks(tenantSlug, propertySlug);
      setTaskTitle(""); setTaskDescription(""); setTaskAssignee(""); setTaskDueAt("");
      setNotice("Housekeeping task created.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to create housekeeping task."); }
    finally { setBusy(""); }
  };

  const updateTask = async (task: Task, status: Task["status"]) => {
    setBusy(task.id); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/tenants/${encodeURIComponent(tenantSlug)}/properties/${encodeURIComponent(propertySlug)}/housekeeping/tasks/${task.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }),
      });
      const body = await response.json() as Api<Task>;
      if (!response.ok) throw new Error(body.error?.message || "Unable to update housekeeping task.");
      await loadTasks(tenantSlug, propertySlug);
      setNotice(`Task updated to ${status.replaceAll("_", " ")}.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to update housekeeping task."); }
    finally { setBusy(""); }
  };

  const updateInspectionItem = async (task: Task, itemIndex: number, checked: boolean) => {
    setBusy(task.id); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/tenants/${encodeURIComponent(tenantSlug)}/properties/${encodeURIComponent(propertySlug)}/housekeeping/tasks/${task.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "inspection_item", itemIndex, checked }),
      });
      const body = await response.json() as Api<Task>;
      if (!response.ok) throw new Error(body.error?.message || "Unable to update inspection checklist.");
      await loadTasks(tenantSlug, propertySlug);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to update inspection checklist."); }
    finally { setBusy(""); }
  };

  const approveInspection = async (task: Task) => {
    setBusy(task.id); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/tenants/${encodeURIComponent(tenantSlug)}/properties/${encodeURIComponent(propertySlug)}/housekeeping/tasks/${task.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "approve_inspection", notes: inspectionNotes[task.id] ?? "" }),
      });
      const body = await response.json() as Api<Task>;
      if (!response.ok) throw new Error(body.error?.message || "Unable to approve room inspection.");
      await loadTasks(tenantSlug, propertySlug);
      setNotice("Room inspection approved. The task can now be completed.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to approve room inspection."); }
    finally { setBusy(""); }
  };

  const changeStatus = async (room: Room, status: string) => {
    setBusy(room._id); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/tenants/${encodeURIComponent(tenantSlug)}/properties/${encodeURIComponent(propertySlug)}/physical-rooms/${room._id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || "Unable to update room status.");
      await refresh(tenantSlug, propertySlug);
      setNotice(`Room ${room.roomNumber} updated to ${pretty(status)}.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to update room status."); }
    finally { setBusy(""); }
  };

  const visibleTasks = useMemo(() => tasks.filter((task) => {
    const matchesStatus = taskStatusFilter === "all" || task.status === taskStatusFilter;
    const room = rooms.find((item) => item._id === task.physicalRoomId);
    const assignee = assignees.find((member) => member.id === task.assignedTo)?.name ?? "";
    const haystack = [task.title, task.description, room?.roomNumber ?? "", assignee].join(" ").toLowerCase();
    return matchesStatus && haystack.includes(taskSearch.trim().toLowerCase());
  }), [tasks, rooms, assignees, taskStatusFilter, taskSearch]);
  const overdueTasks = currentTime ? tasks.filter((task) => task.dueAt && new Date(task.dueAt).getTime() < currentTime && !["completed", "cancelled"].includes(task.status)).length : 0;
  const activeTasks = tasks.filter((task) => ["open", "in_progress"].includes(task.status)).length;
  const dueSoonTasks = currentTime ? tasks.filter((task) => task.dueAt && new Date(task.dueAt).getTime() >= currentTime && new Date(task.dueAt).getTime() <= currentTime + 86_400_000 && ["open", "in_progress"].includes(task.status)) : [];
  const unassignedTasks = tasks.filter((task) => !task.assignedTo && ["open", "in_progress"].includes(task.status));
  const workloadByStaff = useMemo(() => assignees.map(member => ({
    ...member,
    openTasks: tasks.filter(task => task.assignedTo === member.id && ["open", "in_progress"].includes(task.status)).length,
    overdueTasks: tasks.filter(task => task.assignedTo === member.id && task.dueAt && currentTime && new Date(task.dueAt).getTime() < currentTime && ["open", "in_progress"].includes(task.status)).length,
  })).sort((a,b) => b.openTasks - a.openTasks), [assignees, tasks, currentTime]);
  const counts = useMemo(() => rooms.reduce<Record<string, number>>((all, room) => { all[room.status] = (all[room.status] ?? 0) + 1; return all; }, {}), [rooms]);
  if (status === "loading" || loading && memberships.length === 0) return <main className="p-12 text-slate-600"><Loader2 className="mr-2 inline animate-spin"/>Loading housekeeping…</main>;

  return <main className="min-h-screen bg-slate-50 px-4 py-10 sm:px-6"><div className="mx-auto max-w-6xl space-y-6">
    <header className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-sm font-semibold uppercase tracking-wide text-teal-700">Property operations</p><h1 className="mt-1 text-3xl font-bold text-slate-950">Housekeeping</h1><p className="mt-2 text-sm text-slate-600">Track room readiness, cleaning and maintenance status.</p></div><button onClick={() => { void refresh(tenantSlug,propertySlug).catch((cause) => setError(cause instanceof Error ? cause.message : "Refresh failed.")); }} disabled={!propertySlug || Boolean(busy)} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold"><RefreshCw size={15}/>Refresh</button></header>
    {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
    {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
    <section className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
      <label className="text-sm font-medium text-slate-700">Tenant<select className={input} value={tenantSlug} onChange={(event) => { setProperties([]); setPropertySlug(""); setTenantSlug(event.target.value); }}><option value="">Choose tenant</option>{memberships.map((item) => <option key={item.id} value={item.tenant.slug}>{item.tenant.name} · {item.role.replaceAll("_"," ")}</option>)}</select></label>
      <label className="text-sm font-medium text-slate-700">Property<select className={input} value={propertySlug} onChange={(event) => setPropertySlug(event.target.value)}><option value="">Choose property</option>{properties.map((item) => <option key={item._id} value={item.slug}>{item.name}</option>)}</select></label>
    </section>
    {!tenantSlug || !propertySlug ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-slate-600"><Building2 className="mx-auto mb-3" size={32}/>Select a property to view room readiness.</div> : <>
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{["ready","occupied","cleaning","maintenance","out_of_service"].map((status) => <div key={status} className="rounded-2xl border border-slate-200 bg-white p-4"><p className="text-2xl font-bold text-slate-950">{counts[status] ?? 0}</p><p className="mt-1 text-sm capitalize text-slate-600">{pretty(status)}</p></div>)}</section>
      {(overdueTasks > 0 || dueSoonTasks.length > 0 || unassignedTasks.length > 0) && <section role="status" className="rounded-2xl border border-amber-300 bg-amber-50 p-5"><div className="flex items-center justify-between gap-3"><h2 className="font-semibold text-amber-950">Room readiness escalation alerts</h2><span className="rounded-full bg-amber-200 px-3 py-1 text-xs font-bold text-amber-950">{overdueTasks + dueSoonTasks.length + unassignedTasks.length} alerts</span></div><div className="mt-3 grid gap-2 sm:grid-cols-3"><p className="rounded-xl bg-white/70 p-3 text-sm text-amber-950"><strong>{overdueTasks}</strong> overdue tasks</p><p className="rounded-xl bg-white/70 p-3 text-sm text-amber-950"><strong>{dueSoonTasks.length}</strong> due within 24 hours</p><p className="rounded-xl bg-white/70 p-3 text-sm text-amber-950"><strong>{unassignedTasks.length}</strong> active unassigned tasks</p></div><div className="mt-3 space-y-2">{tasks.filter(task => task.dueAt && currentTime && new Date(task.dueAt).getTime() < currentTime && ["open","in_progress"].includes(task.status)).slice(0,5).map(task => <p key={task.id} className="text-xs text-amber-950">{task.title} · Room {rooms.find(room => room._id === task.physicalRoomId)?.roomNumber ?? "—"} · overdue since {new Date(task.dueAt!).toLocaleString()}</p>)}</div></section>}
      {canUpdate && workloadByStaff.length > 0 && <section className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex items-center justify-between gap-3"><h2 className="font-semibold text-slate-950">Housekeeping team workload</h2><span className="text-xs text-slate-500">Current open tasks · not a predictive forecast</span></div><div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{workloadByStaff.map(member => <article key={member.id} className="rounded-xl bg-slate-50 p-3"><p className="truncate text-sm font-semibold text-slate-900">{member.name}</p><p className="mt-1 text-xs text-slate-500">{member.openTasks} active · {member.overdueTasks} overdue</p><div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-teal-700" style={{ width: `${Math.min(100, member.openTasks * 12.5)}%` }}/></div></article>)}</div></section>}
      {!canUpdate && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Your role can view room status. A housekeeping team member or tenant owner can update it.</div>}
      {canUpdate && <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
        <div><h2 className="text-lg font-semibold text-slate-950">Housekeeping task management</h2><p className="text-sm text-slate-500">Create room-specific cleaning tasks, assign a team member and track deadlines and completion.</p></div>
        <form onSubmit={(event) => void createTask(event)} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="text-sm">Room<select required className={input} value={taskRoomId} onChange={(event) => setTaskRoomId(event.target.value)}><option value="">Choose room</option>{rooms.map((room) => <option key={room._id} value={room._id}>{room.roomNumber}</option>)}</select></label>
          <label className="text-sm">Task title<input required minLength={3} maxLength={120} className={input} value={taskTitle} onChange={(event) => setTaskTitle(event.target.value)} placeholder="Prepare room"/></label>
          <label className="text-sm">Deadline<input type="datetime-local" className={input} value={taskDueAt} onChange={(event) => setTaskDueAt(event.target.value)}/></label>
          <label className="text-sm">Assign to<select className={input} value={taskAssignee} onChange={(event) => setTaskAssignee(event.target.value)}><option value="">Unassigned</option>{assignees.map((member) => <option key={member.id} value={member.id}>{member.name} · {member.role.replaceAll("_", " ")}</option>)}</select></label>
          <label className="text-sm">Description<input maxLength={2000} className={input} value={taskDescription} onChange={(event) => setTaskDescription(event.target.value)} placeholder="Task instructions"/></label>
          <div className="sm:col-span-2 lg:col-span-5"><button disabled={busy === "task" || !rooms.length || !taskRoomId} className="rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy === "task" ? "Creating…" : "Create housekeeping task"}</button></div>
        </form>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-slate-50 p-3"><p className="text-2xl font-bold text-slate-950">{tasks.length}</p><p className="text-xs text-slate-500">Total tasks</p></div>
          <div className="rounded-xl bg-slate-50 p-3"><p className="text-2xl font-bold text-slate-950">{activeTasks}</p><p className="text-xs text-slate-500">Active tasks</p></div>
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3"><p className="text-2xl font-bold text-rose-800">{overdueTasks}</p><p className="text-xs text-rose-700">Overdue · needs attention</p></div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">Search<input className={input} value={taskSearch} onChange={(event) => setTaskSearch(event.target.value)} placeholder="Task, room or assignee"/></label>
          <label className="text-sm">Status<select className={input} value={taskStatusFilter} onChange={(event) => setTaskStatusFilter(event.target.value)}><option value="all">All statuses</option>{["open","in_progress","completed","cancelled"].map((value) => <option key={value} value={value}>{pretty(value)}</option>)}</select></label>
        </div>
        {tasks.length === 0 ? <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No housekeeping tasks have been created for this property.</p> : visibleTasks.length === 0 ? <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No tasks match these filters.</p> : <div className="space-y-3">{visibleTasks.map((task) => {
          const room = rooms.find((item) => item._id === task.physicalRoomId);
          return <article key={task.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4">
            <div className="min-w-0 flex-1"><p className="font-semibold text-slate-900">{task.title} · Room {room?.roomNumber ?? "—"}</p>{task.description && <p className="mt-1 text-sm text-slate-600">{task.description}</p>}<p className="mt-1 text-xs text-slate-500">Assignee: {assignees.find((member) => member.id === task.assignedTo)?.name ?? "Unassigned"} · Due: {task.dueAt ? new Date(task.dueAt).toLocaleString() : "No deadline"}</p><p className="mt-1 text-xs text-slate-500">History: {task.statusHistory.map((entry) => `${entry.status.replaceAll("_", " ")} · ${new Date(entry.changedAt).toLocaleString()}`).join(" → ")}</p>
              {task.inspectionChecklist?.length ? <div className="mt-3 rounded-xl bg-slate-50 p-3"><div className="flex items-center justify-between gap-2"><p className="text-xs font-bold text-slate-700">Room inspection checklist</p><span className="text-[10px] text-slate-500">{task.inspectionChecklist.filter(item => item.checked).length}/{task.inspectionChecklist.length} complete</span></div><div className="mt-2 grid gap-2 sm:grid-cols-2">{task.inspectionChecklist.map((item,index) => <label key={index} className="flex items-start gap-2 text-xs text-slate-700"><input type="checkbox" checked={item.checked} disabled={Boolean(busy) || task.status === "completed"} onChange={event => void updateInspectionItem(task,index,event.target.checked)} className="mt-0.5"/><span className={item.checked ? "line-through text-slate-400" : ""}>{item.title}</span></label>)}</div>{canApprove && !task.inspectionApprovedAt && task.inspectionChecklist.every(item => item.checked) && <div className="mt-3 flex flex-wrap gap-2"><input value={inspectionNotes[task.id] ?? ""} onChange={event => setInspectionNotes(current => ({ ...current,[task.id]:event.target.value }))} maxLength={1000} placeholder="Manager inspection note (optional)" className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"/><button type="button" disabled={Boolean(busy)} onClick={() => void approveInspection(task)} className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white">Approve inspection</button></div>}{task.inspectionApprovedAt && <p className="mt-2 text-xs font-semibold text-emerald-700">Inspection approved · {new Date(task.inspectionApprovedAt).toLocaleString()}</p>}</div> : null}
            </div>
            <div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-slate-100 px-3 py-1 text-xs capitalize">{task.status.replaceAll("_", " ")}</span>{task.status === "open" && <button disabled={Boolean(busy)} onClick={() => void updateTask(task, "in_progress")} className="rounded-lg border px-3 py-2 text-xs font-semibold">Start</button>}{task.status === "in_progress" && <button disabled={Boolean(busy) || Boolean(task.inspectionChecklist?.length && !task.inspectionApprovedAt)} onClick={() => void updateTask(task, "completed")} className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Complete</button>}</div>
          </article>;
        })}</div>}
      </section>}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{rooms.map((room) => <article key={room._id} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5"><div className="flex items-center justify-between"><div><p className="text-lg font-bold text-slate-950">Room {room.roomNumber}</p><p className="text-xs text-slate-500">{room.floor || "Floor not specified"}</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs capitalize">{pretty(room.status)}</span></div>{canUpdate && <div className="flex flex-wrap gap-2">{(next[room.status] ?? []).map((target) => <button key={target} onClick={() => void changeStatus(room,target)} disabled={Boolean(busy)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-semibold capitalize text-slate-700 hover:bg-slate-50 disabled:opacity-50">{target === "ready" ? <Check size={13}/> : target === "maintenance" || target === "out_of_service" ? <Wrench size={13}/> : <Brush size={13}/>} {pretty(target)}</button>)}</div>}</article>)}</section>
      {!rooms.length && <p className="rounded-xl bg-white p-8 text-center text-sm text-slate-500">No physical rooms have been registered for this property yet.</p>}
    </>}
  </div></main>;
}
