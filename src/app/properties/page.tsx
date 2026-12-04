import type { Metadata } from "next";
import PropertyDirectory from "@/components/PropertyDirectory";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Explore stays and properties",
  description: "Discover independent hotels, resorts and guesthouses. Compare properties and book directly through Zain Serenity.",
  alternates: { canonical: "/properties" },
  openGraph: { title: "Explore stays | Zain Serenity", description: "Discover properties and book your next stay directly.", url: "/properties", type: "website" },
  twitter: { card: "summary", title: "Explore stays | Zain Serenity", description: "Discover properties and book directly." },
};

export default function PropertiesPage() {
  return <PropertyDirectory />;
}
