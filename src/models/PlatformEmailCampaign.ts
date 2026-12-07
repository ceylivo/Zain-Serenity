import mongoose, { Schema, type Model } from "mongoose";

export type PlatformCampaignAudience = "active_owners" | "all_verified_users" | "custom";
export type PlatformCampaignStatus = "sending" | "sent" | "partial" | "failed";

export interface IPlatformEmailCampaign {
  subject: string;
  audience: PlatformCampaignAudience;
  recipientCount: number;
  accepted: boolean;
  acceptedCount: number;
  rejectedCount: number;
  status: PlatformCampaignStatus;
  idempotencyKey: string;
  messageId?: string;
  failureReason?: string;
  sentBy: mongoose.Types.ObjectId;
  sentAt?: Date;
  createdAt: Date;
}

const CampaignSchema = new Schema<IPlatformEmailCampaign>({
  subject: { type: String, required: true, maxlength: 140 },
  audience: { type: String, enum: ["active_owners", "all_verified_users", "custom"], required: true },
  recipientCount: { type: Number, required: true, min: 0, max: 500 },
  accepted: { type: Boolean, required: true, default: false },
  acceptedCount: { type: Number, default: 0, min: 0, max: 500 },
  rejectedCount: { type: Number, default: 0, min: 0, max: 500 },
  status: { type: String, enum: ["sending", "sent", "partial", "failed"], required: true, default: "sending", index: true },
  idempotencyKey: { type: String, required: true, maxlength: 128 },
  messageId: { type: String, maxlength: 255 },
  failureReason: { type: String, maxlength: 300 },
  sentBy: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  sentAt: { type: Date },
}, { timestamps: { createdAt: true, updatedAt: false }, versionKey: false });

CampaignSchema.index(
  { sentBy: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } },
);

const PlatformEmailCampaign: Model<IPlatformEmailCampaign> =
  mongoose.models.PlatformEmailCampaign ||
  mongoose.model<IPlatformEmailCampaign>("PlatformEmailCampaign", CampaignSchema);

export default PlatformEmailCampaign;
