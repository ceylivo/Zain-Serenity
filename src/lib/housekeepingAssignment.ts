import "server-only";
import mongoose from "mongoose";
import Membership from "@/models/Membership";
import HousekeepingTask from "@/models/HousekeepingTask";

/**
 * Deterministic least-loaded assignment for housekeeping work.
 * Only active housekeeping members explicitly assigned to this property are eligible.
 * If the property has no eligible housekeeping staff, the task remains unassigned.
 */
export async function selectLeastLoadedHousekeeper(input: {
  tenantId: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  session?: mongoose.ClientSession;
}): Promise<mongoose.Types.ObjectId | undefined> {
  const membersQuery = Membership.find({
    tenantId: input.tenantId,
    status: "active",
    role: "housekeeping",
    propertyIds: input.propertyId,
  }).select("userId").sort({ createdAt: 1 }).limit(50);
  if (input.session) membersQuery.session(input.session);
  const members = await membersQuery.lean();
  if (!members.length) return undefined;

  const userIds = members.map((member) => member.userId);
  const workloadQuery = HousekeepingTask.aggregate([
    { $match: {
      tenantId: input.tenantId,
      propertyId: input.propertyId,
      assignedTo: { $in: userIds },
      status: { $in: ["open", "in_progress"] },
    } },
    { $group: { _id: "$assignedTo", count: { $sum: 1 } } },
  ]);
  if (input.session) workloadQuery.session(input.session);
  const workloads = await workloadQuery;
  const counts = new Map(workloads.map((item) => [item._id.toString(), item.count]));
  const selected = [...members].sort((a, b) =>
    (counts.get(a.userId.toString()) ?? 0) - (counts.get(b.userId.toString()) ?? 0) ||
    a.userId.toString().localeCompare(b.userId.toString())
  )[0];
  return selected?.userId;
}
