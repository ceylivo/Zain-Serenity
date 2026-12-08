import "server-only";
import mongoose from "mongoose";
import dbConnect from "@/lib/dbConnect";
import PlatformFeatureFlag from "@/models/PlatformFeatureFlag";

/** Stable FNV-1a bucket: a tenant remains in the same rollout cohort. */
export function rolloutBucket(key: string, subject: string): number {
  const input = key + ":" + subject;
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % 100;
}

export async function isPlatformFeatureEnabled(input: {
  key: string;
  tenantId?: string | mongoose.Types.ObjectId | null;
  subjectId?: string | null;
}): Promise<boolean> {
  if (!/^[a-z][a-z0-9-]{2,79}$/.test(input.key)) return false;
  await dbConnect();
  const flag = await PlatformFeatureFlag.findOne({ key: input.key })
    .select("enabled rolloutPercentage tenantAllowlist").lean();
  if (!flag?.enabled) return false;
  const tenantId = input.tenantId?.toString();
  if (tenantId && flag.tenantAllowlist.some((id) => id.toString() === tenantId)) return true;
  if (flag.rolloutPercentage <= 0) return false;
  if (flag.rolloutPercentage >= 100) return true;
  const subject = tenantId || input.subjectId;
  if (!subject) return false;
  return rolloutBucket(input.key, subject) < flag.rolloutPercentage;
}
