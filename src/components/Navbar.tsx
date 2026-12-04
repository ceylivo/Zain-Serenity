"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { useState } from "react";
import { ArrowUpRight, Menu, X } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";

const links = [{href:"/properties",label:"Explore stays"},{href:"/about",label:"About"},{href:"/contact",label:"Contact"}];

export default function Navbar() {
  const pathname=usePathname();
  const {data:session,status}=useSession();
  const [open,setOpen]=useState(false);
  return <header className="sticky top-0 z-50 border-b border-[var(--border)] bg-[var(--surface)]/90 backdrop-blur-xl">
    <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between px-4 sm:px-8">
      <Link href="/" aria-label="Zain Serenity home" className="shrink-0"><><Image src="/brand/zain-serenity-logo.svg" alt="Zain Serenity — Hospitality Platform" width={270} height={64} priority className="brand-logo-light h-12 w-auto"/><Image src="/brand/zain-serenity-logo-dark.svg" alt="Zain Serenity — Hospitality Platform" width={270} height={64} className="brand-logo-dark h-12 w-auto"/></></Link>
      <nav aria-label="Main navigation" className="hidden items-center gap-8 md:flex">{links.map(link=><Link key={link.href} href={link.href} aria-current={pathname===link.href?"page":undefined} className={`text-sm font-medium transition hover:text-[var(--accent-strong)] ${pathname===link.href?"text-[var(--accent-strong)]":"text-[var(--muted)]"}`}>{link.label}</Link>)}</nav>
      <div className="hidden items-center gap-3 md:flex"><ThemeToggle compact/>{status==="loading"?<span className="h-10 w-24 animate-pulse rounded-full bg-[var(--surface-muted)]"/>:session?.user?<><Link href="/workspace" className="rounded-full border border-[var(--border)] px-5 py-2.5 text-sm font-semibold">Workspace</Link><button type="button" onClick={()=>void signOut({callbackUrl:"/"})} className="rounded-full bg-[var(--brand-strong)] px-5 py-2.5 text-sm font-semibold text-white">Sign out</button></>:<><Link href="/login" className="px-3 py-2 text-sm font-semibold text-[var(--muted)] hover:text-[var(--foreground)]">Sign in</Link><Link href="/register?callbackUrl=/workspace/setup" className="inline-flex items-center gap-2 rounded-full bg-[var(--brand-strong)] px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-90">For properties <ArrowUpRight size={15}/></Link></>}</div>
      <div className="flex items-center gap-2 md:hidden"><ThemeToggle compact/><button type="button" onClick={()=>setOpen(value=>!value)} aria-label={open?"Close menu":"Open menu"} aria-expanded={open} className="rounded-xl border border-[var(--border)] p-2.5">{open?<X size={19}/>:<Menu size={19}/>}</button></div>
    </div>
    {open&&<nav aria-label="Mobile navigation" className="border-t border-[var(--border)] bg-[var(--surface)] px-5 py-5 md:hidden"><div className="mx-auto flex max-w-7xl flex-col gap-1">{links.map(link=><Link key={link.href} href={link.href} onClick={()=>setOpen(false)} className="rounded-xl px-3 py-3 text-sm font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)]">{link.label}</Link>)}<div className="my-2 border-t border-[var(--border)]"/>{session?.user?<><Link href="/workspace" onClick={()=>setOpen(false)} className="rounded-xl px-3 py-3 text-sm font-semibold">Open workspace</Link><button type="button" onClick={()=>void signOut({callbackUrl:"/"})} className="rounded-xl bg-[var(--brand-strong)] px-4 py-3 text-left text-sm font-semibold text-white">Sign out</button></>:<><Link href="/login" onClick={()=>setOpen(false)} className="rounded-xl px-3 py-3 text-sm font-semibold">Sign in</Link><Link href="/register?callbackUrl=/workspace/setup" onClick={()=>setOpen(false)} className="rounded-xl bg-[var(--brand-strong)] px-4 py-3 text-sm font-semibold text-white">Create a property workspace</Link></>}</div></nav>}
  </header>;
}
