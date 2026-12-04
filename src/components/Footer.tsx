import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Building2 } from "lucide-react";

const footerGroups = [
  {title:"Discover",links:[{href:"/properties",label:"Explore stays"},{href:"/about",label:"About us"}]},
  {title:"For hospitality teams",links:[{href:"/workspace/setup",label:"Create a workspace"},{href:"/login",label:"Team sign in"},{href:"/contact",label:"Talk to us"}]},
];

export default function Footer() {
  return <footer className="border-t border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)]">
    <div className="mx-auto grid max-w-7xl gap-12 px-5 py-14 sm:px-8 lg:grid-cols-[1.5fr_1fr_1fr]">
      <div><Link href="/" aria-label="Zain Serenity home"><><Image src="/brand/zain-serenity-logo.svg" alt="Zain Serenity" width={270} height={64} className="brand-logo-light h-12 w-auto"/><Image src="/brand/zain-serenity-logo-dark.svg" alt="Zain Serenity" width={270} height={64} className="brand-logo-dark h-12 w-auto"/></></Link><p className="mt-5 max-w-sm text-sm leading-7 text-[var(--muted)]">A connected hospitality platform for discovering places to stay and managing the work behind every guest experience.</p><Link href="/contact" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent-strong)]">Connect with our team <ArrowUpRight size={15}/></Link></div>
      {footerGroups.map(group=><div key={group.title}><h2 className="text-sm font-semibold">{group.title}</h2><ul className="mt-5 space-y-3">{group.links.map(link=><li key={link.href}><Link href={link.href} className="text-sm text-[var(--muted)] transition hover:text-[var(--accent-strong)]">{link.label}</Link></li>)}</ul></div>)}
    </div>
    <div className="border-t border-[var(--border)]"><div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-5 text-xs text-[var(--muted)] sm:flex-row sm:items-center sm:justify-between sm:px-8"><p>© {new Date().getFullYear()} Zain Serenity. All rights reserved.</p><p className="inline-flex items-center gap-2"><Building2 size={14}/> Built for modern hospitality</p></div></div>
  </footer>;
}
