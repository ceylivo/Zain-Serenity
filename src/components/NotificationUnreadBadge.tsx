"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useLocale } from "@/components/LocaleProvider";

type UnreadResponse = { unreadCount?: number };

export default function NotificationUnreadBadge() {
  const { status } = useSession();
  const { t } = useLocale();
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (status !== "authenticated") return;
    let active = true;
    const refresh = async () => {
      try {
        const response = await fetch("/api/notifications?limit=1", { cache: "no-store" });
        if (!response.ok) return;
        const body = await response.json() as UnreadResponse;
        if (active) setCount(Math.max(0, body.unreadCount ?? 0));
      } catch { /* The badge is supplementary; inbox access remains available. */ }
    };
    const onUpdated = () => { void refresh(); };
    window.addEventListener("zs-notifications-updated", onUpdated);
    const interval = window.setInterval(onUpdated, 45000);
    void (async () => {
      try {
        const response = await fetch("/api/notifications?limit=1", { cache: "no-store" });
        if (!response.ok) return;
        const body = await response.json() as UnreadResponse;
        if (active) setCount(Math.max(0, body.unreadCount ?? 0));
      } catch { /* The badge is supplementary; inbox access remains available. */ }
    })();
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("zs-notifications-updated", onUpdated);
    };
  }, [status]);

  if (status !== "authenticated" || count < 1) return null;
  return (
    <span
      aria-label={`${count} ${t("notifications.unread")}`}
      className="inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--accent-strong)] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white"
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}
