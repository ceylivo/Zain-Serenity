import mongoose, { Schema, type Model } from "mongoose";

export interface IRateCalendarOverride {
  tenantId: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  roomTypeId: mongoose.Types.ObjectId;
  ratePlanId: mongoose.Types.ObjectId;
  date: string;
  nightlyRateMinor: number;
  currency: string;
  reason: string;
  createdBy: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const RateCalendarOverrideSchema = new Schema<IRateCalendarOverride>({
  tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, immutable: true },
  propertyId: { type: Schema.Types.ObjectId, ref: "Property", required: true, immutable: true },
  roomTypeId: { type: Schema.Types.ObjectId, ref: "RoomType", required: true, immutable: true },
  ratePlanId: { type: Schema.Types.ObjectId, ref: "RatePlan", required: true, immutable: true },
  date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  nightlyRateMinor: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  currency: { type: String, required: true, uppercase: true, trim: true, minlength: 3, maxlength: 3 },
  reason: { type: String, required: true, trim: true, maxlength: 300 },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
}, { timestamps: true, versionKey: false });

RateCalendarOverrideSchema.index({ tenantId: 1, propertyId: 1, ratePlanId: 1, date: 1 }, { unique: true });
RateCalendarOverrideSchema.index({ tenantId: 1, propertyId: 1, date: 1 });

const RateCalendarOverride: Model<IRateCalendarOverride> =
  mongoose.models.RateCalendarOverride || mongoose.model<IRateCalendarOverride>("RateCalendarOverride", RateCalendarOverrideSchema);
export default RateCalendarOverride;
