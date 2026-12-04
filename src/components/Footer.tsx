import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Building2, Compass, ShieldCheck } from "lucide-react";

const footerGroups = [
  { title: "Discover", links: [{ href: "/properties", label: "Explore stays" }, { href: "/about", label: "Our story" }, { href: "/contact", label: "Contact" }] },
  { title: "For property owners", links: [{ href: "/workspace/setup", label: "List and manage for free" }, { href: "/login", label: "Owner sign in" }, { href: "/about#owners", label: "How it works" }] },
  { title: "Your information", links: [{ href: "/privacy", label: "Privacy policy" }, { href: "/terms", label: "Terms of service" }] },
];

export default function Footer() {
  return <footer className="border-t border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)]">
    <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 sm:px-8 md:grid-cols-2 xl:grid-cols-[1.5fr_1fr_1fr_1fr]">
      <div>
        <Link href="/" aria-label="Zain Serenity home"><Image src="/brand/zain-serenity-logo.svg" alt="Zain Serenity" width={280} height={72} className="brand-logo-light h-14 w-auto"/><Image src="/brand/zain-serenity-logo-dark.svg" alt="Zain Serenity" width={280} height={72} className="brand-logo-dark h-14 w-auto"/></Link>
        <p className="mt-5 max-w-sm text-sm leading-7 text-[var(--muted)]">Discover independent places to stay, book directly and give hospitality teams a better way to run their properties.</p>
        <Link href="/properties" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent-strong)]">Find your next stay <ArrowUpRight size={15}/></Link>
      </div>
      {footerGroups.map(group => <div key={group.title}><h2 className="text-sm font-semibold">{group.title}</h2><ul className="mt-5 space-y-3">{group.links.map(link => <li key={link.href}><Link href={link.href} className="text-sm text-[var(--muted)] transition-colors duration-200 hover:text-[var(--accent-strong)]">{link.label}</Link></li>)}</ul></div>)}
    </div>
    <div className="border-t border-[var(--border)]"><div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-5 text-xs text-[var(--muted)] sm:flex-row sm:items-center sm:justify-between sm:px-8">
      <p>© {new Date().getFullYear()} Zain Serenity. All rights reserved.</p>
      <p className="inline-flex items-center gap-2"><Building2 size={14}/> Core owner workspace currently has no subscription fee.</p>
      <p>Designed and built by <span className="font-semibold text-[var(--foreground)]">Zain Shah</span> · <span className="font-semibold text-[var(--foreground)]">Ceylivo Studio</span></p>
    </div></div>
  </footer>;
}