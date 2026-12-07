import "server-only";
import { isIP } from "node:net";
export function getTrustedClientIp(headers: Headers): string | null {
  const value = headers.get("cf-connecting-ip")?.trim();
  if (!value || isIP(value) === 0) return null;
  return value;
}
