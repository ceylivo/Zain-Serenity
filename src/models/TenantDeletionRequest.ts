import mongoose, { Schema, type Model } from "mongoose";

export type TenantDeletionRequestStatus = "requested" | "approved" | "rejected" | "cancelled";
export interface ITenantDeletionRequest {
  tenantId: mongoose.Types.ObjectId;
  requestedByUserId: mongoose.Types.ObjectId;
  reason: string;
  confirmationSlug: string;
  status: TenantDeletionRequestStatus;
  reviewedByUserId?: mongoose.Types.ObjectId;
  reviewedAt?: Date;
  reviewNote?: string;
  cancelledAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const TenantDeletionRequestSchema = new Schema<ITenantDeletionRequest>({
  tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, immutable: true, index: true },
  requestedByUserId: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  reason: { type: String, required: true, trim: true, minlength: 20, maxlength: 1000 },
  confirmationSlug: { type: String, required: true, trim: true, maxlength: 63 },
  status: { type: String, enum: ["requested", "approved", "rejected", "cancelled"], default: "requested", required: true, index: true },
  reviewedByUserId: { type: Schema.Types.ObjectId, ref: "User" },
  reviewedAt: { type: Date },
  reviewNote: { type: String, trim: true, maxlength: 1000 },
  cancelledAt: { type: Date },
}, { timestamps: true, versionKey: false });

TenantDeletionRequestSchema.index({ tenantId: 1, status: 1, createdAt: -1 });
TenantDeletionRequestSchema.index({ tenantId: 1 }, { unique: true, partialFilterExpression: { status: "requested" }, name: "one_pending_deletion_request_per_tenant" });

const TenantDeletionRequest: Model<ITenantDeletionRequest> = mongoose.models.TenantDeletionRequest || mongoose.model<ITenantDeletionRequest>("TenantDeletionRequest", TenantDeletionRequestSchema);
export default TenantDeletionRequest;
