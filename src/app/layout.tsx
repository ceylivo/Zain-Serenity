import type { Metadata, Viewport } from "next";
import "./globals.css";
import Providers from "@/components/Providers";
import PublicLayoutWrapper from "@/components/PublicLayoutWrapper";
import { HeroLoadingProvider } from "@/components/HeroLoadingContext";
import ThemeProvider from "@/components/ThemeProvider";
import Script from "next/script";
import LocaleProvider from "@/components/LocaleProvider";
import { Outfit, DM_Serif_Display, Noto_Naskh_Arabic } from "next/font/google";
import PlatformAnalytics from "@/components/PlatformAnalytics";
import OfflineStatus from "@/components/OfflineStatus";

const uiFont = Outfit({ subsets: ["latin"], variable: "--font-ui", display: "swap" });
const editorialFont = DM_Serif_Display({ subsets: ["latin"], weight: "400", variable: "--font-editorial", display: "swap" });
const urduFont = Noto_Naskh_Arabic({ subsets: ["arabic"], weight: "400", variable: "--font-urdu", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_BASE_URL || "https://zainserenity.vercel.app"),
  title: { default: "Zain Serenity | Hospitality, beautifully managed", template: "%s | Zain Serenity" },
  description: "A modern hospitality platform for property discovery, direct reservations and connected hotel operations. Manage every stay, team and property in one place.",
  applicationName: "Zain Serenity",
  keywords: ["hospitality software", "hotel management platform", "property management system", "hotel booking platform", "multi-property operations", "hospitality SaaS"],
  authors: [{ name: "Zain Serenity" }], creator: "Zain Serenity", publisher: "Zain Serenity",
  openGraph: { type: "website", url: process.env.NEXT_PUBLIC_BASE_URL || "https://zainserenity.vercel.app", siteName: "Zain Serenity", title: "Zain Serenity | Hospitality, beautifully managed", description: "Discover stays and run hospitality operations through one connected platform.", locale: "en_US", images: [{ url: "/brand/zain-serenity-social.svg", width: 1200, height: 630, alt: "Zain Serenity hospitality platform" }] },
  twitter: { card: "summary_large_image", title: "Zain Serenity | Hospitality, beautifully managed", description: "Property discovery, reservations and operations in one platform.", images: ["/brand/zain-serenity-social.svg"] },
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Zain Serenity" },
  icons: { icon: "/brand/zain-serenity-mark.svg", shortcut: "/brand/zain-serenity-mark.svg", apple: "/brand/zain-serenity-mark.svg" },
  robots: { index: true, follow: true }, category: "technology",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, maximumScale: 5, themeColor: "#5b5ce2", colorScheme: "light dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = "en";
  return <html lang={locale} dir="ltr" suppressHydrationWarning><body className={`${uiFont.variable} ${editorialFont.variable} ${urduFont.variable} min-h-screen antialiased`}>
    <Script id="locale-preload" strategy="beforeInteractive">{`try { const isUrdu = document.cookie.split(";").some((entry) => entry.trim() === "zs-locale=ur"); document.documentElement.lang = isUrdu ? "ur" : "en"; document.documentElement.dir = isUrdu ? "rtl" : "ltr"; } catch {}`}</Script>
    <Script id="theme-preload" strategy="beforeInteractive">{`try { const saved = localStorage.getItem("zain-serenity-theme"); const dark = saved === "dark" || (saved !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches); document.documentElement.dataset.theme = dark ? "dark" : "light"; document.documentElement.style.colorScheme = dark ? "dark" : "light"; } catch {}`}</Script>
    {process.env.NEXT_PUBLIC_GA_ID ? <>
      <Script src={"https://www.googletagmanager.com/gtag/js?id=" + process.env.NEXT_PUBLIC_GA_ID} strategy="afterInteractive" />
      <Script id="ga4-init" strategy="afterInteractive">{ "window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);} gtag('js', new Date()); gtag('config', '" + process.env.NEXT_PUBLIC_GA_ID + "', { page_path: window.location.pathname });" }</Script>
    </> : null}
    <LocaleProvider initialLocale={locale}><ThemeProvider><HeroLoadingProvider><Providers><PlatformAnalytics/><OfflineStatus/><PublicLayoutWrapper>{children}</PublicLayoutWrapper></Providers></HeroLoadingProvider></ThemeProvider></LocaleProvider>
  </body></html>;
}
