import "server-only";
import AuditLog, { type IAuditLog } from "@/models/AuditLog";

type AuditEntry = Omit<IAuditLog, "createdAt">;

export async function writeAuditLog(entry: AuditEntry): Promise<void> {
  try {
    await AuditLog.create(entry);
  } catch (error) {
    // Business mutations must not be reported as failed after they have committed.
    // The failure is still surfaced to server logs for operational follow-up.
    console.error("Audit log persistence failed", {
      action: entry.action,
      resourceType: entry.resourceType,
      resourceId: entry.resourceId,
      error,
    });
  }
}
