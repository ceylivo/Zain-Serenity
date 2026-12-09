import mongoose, { Schema, type Model } from "mongoose";

export interface IPlatformSupportGrant {
  tenantId: mongoose.Types.ObjectId;
  grantedToUserId: mongoose.Types.ObjectId;
  grantedByUserId: mongoose.Types.ObjectId;
  reason: string;
  expiresAt: Date;
  revokedAt?: Date;
  revokedByUserId?: mongoose.Types.ObjectId;
  revocationReason?: "owner_revoked" | "expired";
  createdAt: Date;
  updatedAt: Date;
}

const PlatformSupportGrantSchema = new Schema<IPlatformSupportGrant>({
  tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, immutable: true, index: true },
  grantedToUserId: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true, index: true },
  grantedByUserId: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  reason: { type: String, required: true, trim: true, minlength: 10, maxlength: 500 },
  expiresAt: { type: Date, required: true, index: true },
  revokedAt: { type: Date },
  revokedByUserId: { type: Schema.Types.ObjectId, ref: "User" },
  revocationReason: { type: String, enum: ["owner_revoked", "expired"] },
}, { timestamps: true, versionKey: false });

PlatformSupportGrantSchema.index({ tenantId: 1, grantedToUserId: 1, expiresAt: -1 });
PlatformSupportGrantSchema.index({ grantedToUserId: 1, revokedAt: 1, expiresAt: 1 });
PlatformSupportGrantSchema.index({ tenantId: 1, grantedToUserId: 1 }, { unique: true, partialFilterExpression: { revokedAt: { $exists: false } }, name: "one_active_support_grant_per_workspace_maintainer" });

const PlatformSupportGrant: Model<IPlatformSupportGrant> = mongoose.models.PlatformSupportGrant || mongoose.model<IPlatformSupportGrant>("PlatformSupportGrant", PlatformSupportGrantSchema);
export default PlatformSupportGrant;
