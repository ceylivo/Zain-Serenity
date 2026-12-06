import "server-only";
import type { ClientSession } from "mongoose";
import AuditLog, { type IAuditLog } from "@/models/AuditLog";

type AuditEntry = Omit<IAuditLog, "createdAt">;
type AuditWriteOptions = {
  session?: ClientSession;
  required?: boolean;
};

export async function writeAuditLog(
  entry: AuditEntry,
  options: AuditWriteOptions = {},
): Promise<void> {
  try {
    if (options.session) {
      await AuditLog.create([entry], { session: options.session });
    } else {
      await AuditLog.create(entry);
    }
  } catch (error) {
    if (options.required) throw error;
    // Best-effort audit remains available for already-committed legacy mutations.
    console.error("Audit log persistence failed", {
      action: entry.action,
      resourceType: entry.resourceType,
      resourceId: entry.resourceId,
      error,
    });
  }
}
