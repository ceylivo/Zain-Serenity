import mongoose, { Schema, type Model } from "mongoose";

export type PromotionStatus = "draft" | "scheduled" | "active" | "paused" | "expired" | "archived";
export type PromotionDiscountType = "percentage" | "fixed";

export interface IPromotion {
  tenantId: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  code: string;
  name: string;
  description?: string;
  status: PromotionStatus;
  discountType: PromotionDiscountType;
  value: number;
  maxDiscount?: number;
  minimumSubtotal: number;
  currency: string;
  startsAt: Date;
  endsAt: Date;
  usageLimit?: number;
  redemptionCount: number;
  firstBookingOnly: boolean;
  roomTypeIds: mongoose.Types.ObjectId[];
  ratePlanIds: mongoose.Types.ObjectId[];
  createdByUserId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const PromotionSchema = new Schema<IPromotion>({
  tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, immutable: true, index: true },
  propertyId: { type: Schema.Types.ObjectId, ref: "Property", required: true, immutable: true, index: true },
  code: { type: String, required: true, uppercase: true, trim: true, minlength: 3, maxlength: 32, match: /^[A-Z0-9][A-Z0-9_-]*$/ },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, default: "", maxlength: 500 },
  status: { type: String, enum: ["draft", "scheduled", "active", "paused", "expired", "archived"], default: "draft", index: true },
  discountType: { type: String, enum: ["percentage", "fixed"], required: true },
  value: { type: Number, required: true, min: 0 },
  maxDiscount: { type: Number, min: 0 },
  minimumSubtotal: { type: Number, default: 0, min: 0 },
  currency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },
  startsAt: { type: Date, required: true },
  endsAt: { type: Date, required: true },
  usageLimit: { type: Number, min: 1 },
  redemptionCount: { type: Number, required: true, default: 0, min: 0 },
  firstBookingOnly: { type: Boolean, default: false },
  roomTypeIds: [{ type: Schema.Types.ObjectId, ref: "RoomType" }],
  ratePlanIds: [{ type: Schema.Types.ObjectId, ref: "RatePlan" }],
  createdByUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true, versionKey: false });

PromotionSchema.index({ tenantId: 1, propertyId: 1, code: 1 }, { unique: true });
PromotionSchema.index({ tenantId: 1, propertyId: 1, status: 1, startsAt: 1, endsAt: 1 });

const Promotion: Model<IPromotion> = mongoose.models.Promotion || mongoose.model<IPromotion>("Promotion", PromotionSchema);
export default Promotion;
