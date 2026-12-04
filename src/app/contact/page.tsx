import type { Metadata } from "next";
import ContactForm from "@/components/ContactForm";

export const metadata: Metadata = {
  title: "Contact the Zain Serenity team",
  description: "Talk to the Zain Serenity team about hospitality software, property onboarding and connected hotel operations.",
  alternates: { canonical: "/contact" },
  openGraph: { title: "Contact Zain Serenity", description: "Talk to our team about your hospitality workspace.", url: "/contact", type: "website" },
};

export default function ContactPage() {
  return <ContactForm />;
}
