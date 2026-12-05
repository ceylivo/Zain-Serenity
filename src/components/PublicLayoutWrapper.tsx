"use client";
import { usePathname } from "next/navigation";
import Navbar from "./Navbar";
import Footer from "./Footer";

export default function PublicLayoutWrapper({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAdminRoute = pathname.startsWith("/admin");
  const isWorkspaceRoute = pathname.startsWith("/workspace");
  const isHomePage = pathname === "/"; // ✅ added missing definition
  if (isAdminRoute || isWorkspaceRoute) {
    return <>{children}</>;
  }

  return (
    <>
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <Navbar />
      
       <main id="main-content" tabIndex={-1} className={`public-site flex-1 ${isHomePage ? "" : "pt-16 md:pt-20"}`}>
        {children}
      </main>
      <Footer />
    </>
  );
}