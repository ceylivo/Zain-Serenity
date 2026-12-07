import "server-only";

export type PlatformRole = "owner" | "maintainer";

type PlatformUser = {
  role?: string;
  platformRole?: string;
};

/**
 * Platform privileges are granted only by the dedicated platformRole field.
 * Legacy property/admin roles must never imply platform-wide ownership.
 */
export function getPlatformRole(user: PlatformUser | null | undefined): PlatformRole | null {
  if (!user) return null;
  return user.platformRole === "owner" || user.platformRole === "maintainer"
    ? user.platformRole
    : null;
}

export function canManagePlatform(user: PlatformUser | null | undefined): boolean {
  return getPlatformRole(user) === "owner";
}
