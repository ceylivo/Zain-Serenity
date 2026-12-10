import mongoose, { Schema, type Model } from "mongoose";

export type PlatformTrustCaseType = "workspace_review" | "guest_dispute" | "payment_dispute" | "abuse_report";
export type PlatformTrustCaseStatus = "open" | "investigating" | "awaiting_response" | "resolved" | "dismissed";
export type PlatformTrustCaseSeverity = "low" | "medium" | "high" | "critical";

export interface IPlatformTrustCase {
  tenantId: mongoose.Types.ObjectId;
  propertyId?: mongoose.Types.ObjectId;
  bookingId?: mongoose.Types.ObjectId;
  caseType: PlatformTrustCaseType;
  subject: string;
  summary: string;
  severity: PlatformTrustCaseSeverity;
  status: PlatformTrustCaseStatus;
  assignedToUserId?: mongoose.Types.ObjectId;
  internalNotes: { body: string; actorId: mongoose.Types.ObjectId; createdAt: Date }[];
  createdBy: mongoose.Types.ObjectId;
  updatedBy: mongoose.Types.ObjectId;
  revision: number;
  resolvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const PlatformTrustCaseSchema = new Schema<IPlatformTrustCase>({
  tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
  propertyId: { type: Schema.Types.ObjectId, ref: "Property", index: true },
  bookingId: { type: Schema.Types.ObjectId, ref: "Booking", index: true },
  caseType: { type: String, enum: ["workspace_review", "guest_dispute", "payment_dispute", "abuse_report"], required: true, index: true },
  subject: { type: String, required: true, trim: true, minlength: 4, maxlength: 160 },
  summary: { type: String, required: true, trim: true, minlength: 10, maxlength: 3000 },
  severity: { type: String, enum: ["low", "medium", "high", "critical"], default: "medium", required: true, index: true },
  status: { type: String, enum: ["open", "investigating", "awaiting_response", "resolved", "dismissed"], default: "open", required: true, index: true },
  assignedToUserId: { type: Schema.Types.ObjectId, ref: "User" },
  internalNotes: [{ body: { type: String, required: true, trim: true, minlength: 2, maxlength: 1200 }, actorId: { type: Schema.Types.ObjectId, ref: "User", required: true }, createdAt: { type: Date, required: true, default: Date.now } }],
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  revision: { type: Number, required: true, default: 0, min: 0 },
  resolvedAt: { type: Date },
}, { timestamps: true, versionKey: false });

PlatformTrustCaseSchema.index({ status: 1, severity: -1, createdAt: -1 });
PlatformTrustCaseSchema.index({ tenantId: 1, status: 1, createdAt: -1 });
PlatformTrustCaseSchema.index({ propertyId: 1, bookingId: 1, createdAt: -1 });

const PlatformTrustCase: Model<IPlatformTrustCase> = mongoose.models.PlatformTrustCase || mongoose.model<IPlatformTrustCase>("PlatformTrustCase", PlatformTrustCaseSchema);
export default PlatformTrustCase;
