import "server-only";

export type PlatformRole = "owner" | "maintainer";

type PlatformUser = {
  email?: string | null;
  role?: string;
  platformRole?: string;
};

/**
 * Platform-wide access is granted by a persisted platformRole or an explicit
 * deployment allowlist used for first-owner bootstrap. Legacy property/admin
 * roles never grant platform privileges.
 */
export function getPlatformRole(user: PlatformUser | null | undefined): PlatformRole | null {
  if (!user) return null;
  if (user.platformRole === "owner" || user.platformRole === "maintainer") {
    return user.platformRole;
  }

  const ownerEmails = (process.env.PLATFORM_OWNER_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  const normalizedEmail = user.email?.trim().toLowerCase();
  if (normalizedEmail && ownerEmails.includes(normalizedEmail)) return "owner";
  return null;
}

export function canManagePlatform(user: PlatformUser | null | undefined): boolean {
  return getPlatformRole(user) === "owner";
}
