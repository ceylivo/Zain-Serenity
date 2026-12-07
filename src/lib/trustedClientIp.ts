import "server-only";
import { isIP } from "node:net";

/**
 * Read only the canonical client IP header written by the trusted ingress.
 * The ingress MUST remove any client-supplied x-real-ip value and overwrite it.
 * Never fall back to x-forwarded-for: its chain is client-controlled unless every
 * proxy hop is explicitly configured and trusted.
 */
export function getTrustedClientIp(headers: Headers): string | null {
  const value = headers.get("x-real-ip")?.trim();
  if (!value || isIP(value) === 0) return null;
  return value;
}
