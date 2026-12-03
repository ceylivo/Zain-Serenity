import mongoose, { Schema, type Model } from "mongoose";
import { TENANT_ROLES, type TenantRole } from "@/models/Membership";

export type MembershipInvitationStatus = "pending" | "accepted" | "revoked";

export interface IMembershipInvitation {
  tenantId: mongoose.Types.ObjectId;
  email: string;
  role: Exclude<TenantRole, "tenant_owner">;
  propertyIds: mongoose.Types.ObjectId[];
  tokenHash: string;
  expiresAt: Date;
  invitedBy: mongoose.Types.ObjectId;
  status: MembershipInvitationStatus;
  acceptedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const assignableRoles = TENANT_ROLES.filter((role) => role !== "tenant_owner");
const MembershipInvitationSchema = new Schema<IMembershipInvitation>({
  tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, immutable: true, index: true },
  email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254, index: true },
  role: { type: String, enum: assignableRoles, required: true },
  propertyIds: [{ type: Schema.Types.ObjectId, ref: "Property", required: true }],
  tokenHash: { type: String, required: true, unique: true, select: false },
  expiresAt: { type: Date, required: true },
  invitedBy: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  status: { type: String, enum: ["pending", "accepted", "revoked"], default: "pending", index: true },
  acceptedAt: { type: Date },
}, { timestamps: true, versionKey: false });

MembershipInvitationSchema.index({ tenantId: 1, email: 1, status: 1, createdAt: -1 });
MembershipInvitationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const MembershipInvitation: Model<IMembershipInvitation> =
  mongoose.models.MembershipInvitation || mongoose.model<IMembershipInvitation>("MembershipInvitation", MembershipInvitationSchema);
export default MembershipInvitation;
