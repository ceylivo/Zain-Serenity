import type { Metadata } from "next";
import HelpContent from "@/components/HelpContent";

export const metadata: Metadata = {
  title: "Traveller help centre",
  description: "A simple guide to discovering stays, checking availability, making a reservation and managing your trip with Zain Serenity.",
};

export default function HelpPage() {
  return <HelpContent />;
}
