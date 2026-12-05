import mongoose, { Schema, type Model } from "mongoose";

export interface IPromotionRedemption {
  tenantId: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  promotionId: mongoose.Types.ObjectId;
  bookingId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  code: string;
  currency: string;
  discountAmount: number;
  createdAt: Date;
}

const PromotionRedemptionSchema = new Schema<IPromotionRedemption>({
  tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, immutable: true },
  propertyId: { type: Schema.Types.ObjectId, ref: "Property", required: true, immutable: true },
  promotionId: { type: Schema.Types.ObjectId, ref: "Promotion", required: true, immutable: true },
  bookingId: { type: Schema.Types.ObjectId, ref: "Booking", required: true, immutable: true },
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  code: { type: String, required: true, uppercase: true, maxlength: 32 },
  currency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },
  discountAmount: { type: Number, required: true, min: 0 },
}, { timestamps: { createdAt: true, updatedAt: false }, versionKey: false });

PromotionRedemptionSchema.index({ tenantId: 1, propertyId: 1, promotionId: 1, bookingId: 1 }, { unique: true });
PromotionRedemptionSchema.index({ tenantId: 1, propertyId: 1, promotionId: 1, createdAt: -1 });
PromotionRedemptionSchema.index({ tenantId: 1, propertyId: 1, userId: 1, createdAt: -1 });

const PromotionRedemption: Model<IPromotionRedemption> = mongoose.models.PromotionRedemption ||
  mongoose.model<IPromotionRedemption>("PromotionRedemption", PromotionRedemptionSchema);
export default PromotionRedemption;
