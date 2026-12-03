"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { CheckCircle2, Loader2, MailCheck, ShieldAlert } from "lucide-react";

type Result = { data?: { tenant?: { name: string; slug: string } }; error?: { message?: string } };

function AcceptWorkspaceInvitationContent() {
  const params = useSearchParams();
  const { status } = useSession();
  const token = params.get("token") ?? "";
  const [state, setState] = useState<"waiting" | "accepting" | "accepted" | "error">("waiting");
  const started = useRef(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (status !== "authenticated" || !token || started.current) return;
    started.current = true;
    let active = true;
    setState("accepting");
    void (async () => {
      try {
        const response = await fetch("/api/membership-invitations/accept", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });
        const body = await response.json() as Result;
        if (!response.ok) throw new Error(body.error?.message || "This invitation could not be accepted.");
        if (!active) return;
        setMessage(body.data?.tenant?.name ? `You now have access to ${body.data.tenant.name}.` : "Your workspace access is active.");
        setState("accepted");
      } catch (cause) {
        if (!active) return;
        setMessage(cause instanceof Error ? cause.message : "This invitation could not be accepted.");
        setState("error");
      }
    })();
    return () => { active = false; };
  }, [status, token]);

  const callbackUrl = `/workspace/invitations/accept?token=${encodeURIComponent(token)}`;
  if (!token) return <main className="mx-auto max-w-xl rounded-2xl border border-rose-200 bg-white p-8 text-center"><ShieldAlert className="mx-auto text-rose-600" size={32}/><h1 className="mt-3 text-xl font-bold">Invitation link is incomplete</h1><p className="mt-2 text-sm text-slate-600">Open the full invitation link from your email.</p></main>;

  return <main className="mx-auto flex min-h-[55vh] max-w-xl items-center justify-center">
    <section className="w-full rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
      {state === "accepted" ? <CheckCircle2 className="mx-auto text-emerald-600" size={36}/> : state === "error" ? <ShieldAlert className="mx-auto text-rose-600" size={36}/> : state === "accepting" || status === "loading" ? <Loader2 className="mx-auto animate-spin text-teal-700" size={36}/> : <MailCheck className="mx-auto text-teal-700" size={36}/>}
      <h1 className="mt-4 text-2xl font-bold text-slate-950">{state === "accepted" ? "Invitation accepted" : state === "error" ? "Invitation could not be accepted" : state === "accepting" || status === "loading" ? "Accepting your invitation" : "Join your workspace"}</h1>
      <p role="status" className="mt-2 text-sm leading-6 text-slate-600">{message || "Sign in using the email address that received this invitation. Your account email must be verified before access is granted."}</p>
      {state === "accepted" ? <Link href="/workspace" className="mt-6 inline-flex rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white">Open workspace</Link> : state === "error" ? <Link href="/workspace" className="mt-6 inline-flex rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700">Go to workspace</Link> : status === "unauthenticated" ? <div className="mt-6 flex flex-col gap-3"><Link href={`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`} className="rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white">Sign in to accept</Link><Link href="/register" className="text-sm font-medium text-teal-700 underline">Create an account first</Link></div> : null}
    </section>
  </main>;
}

export default function AcceptWorkspaceInvitationPage() {
  return (
    <Suspense fallback={<main className="mx-auto flex min-h-[55vh] max-w-xl items-center justify-center text-slate-600">Loading invitation…</main>}>
      <AcceptWorkspaceInvitationContent />
    </Suspense>
  );
}
