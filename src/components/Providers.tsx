"use client";

import { SessionProvider, useSession } from "next-auth/react";
import { useEffect } from "react";

/**
 * Sends only the authentication method to analytics.
 * Do not forward database IDs, email addresses, names, or other account
 * identifiers to Google Analytics.
 */
function LoginMethodTracker() {
  const { status } = useSession();

  useEffect(() => {
    if (status !== "authenticated" || typeof window === "undefined") return;

    const gtag = (window as Window & {
      gtag?: (...args: unknown[]) => void;
    }).gtag;
    if (!gtag) return;

    const loginMethod = window.localStorage.getItem("loginMethod");
    if (!loginMethod) return;

    gtag("event", "login", { method: loginMethod });
    window.localStorage.removeItem("loginMethod");
  }, [status]);

  return null;
}

function ServiceWorkerRegistration() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // PWA enhancement is optional; the website remains fully usable without it.
    });
  }, []);
  return null;
}

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <LoginMethodTracker />\n      <ServiceWorkerRegistration />
      {children}
    </SessionProvider>
  );
}
