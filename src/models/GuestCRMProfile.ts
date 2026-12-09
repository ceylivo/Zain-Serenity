import mongoose, { Schema, type Model } from "mongoose";

export type GuestCRMLabel = "standard" | "repeat" | "vip";
export interface IGuestCRMProfile {
  tenantId: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  guestUserId: mongoose.Types.ObjectId;
  label: GuestCRMLabel;
  preferences: { bedType: "any" | "king" | "queen" | "twin"; floor: "any" | "low" | "high"; arrivalNotes: string };
  marketingConsent: boolean;
  marketingConsentAt?: Date;
  marketingConsentSource?: "guest_preferences";
  internalNotes: { body: string; createdBy: mongoose.Types.ObjectId; createdAt: Date }[];
  updatedBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}
const GuestCRMProfileSchema = new Schema<IGuestCRMProfile>({
  tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, immutable: true },
  propertyId: { type: Schema.Types.ObjectId, ref: "Property", required: true, immutable: true },
  guestUserId: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  label: { type: String, enum: ["standard", "repeat", "vip"], default: "standard" },
  preferences: {
    bedType: { type: String, enum: ["any", "king", "queen", "twin"], default: "any" },
    floor: { type: String, enum: ["any", "low", "high"], default: "any" },
    arrivalNotes: { type: String, trim: true, maxlength: 500, default: "" },
  },
  marketingConsent: { type: Boolean, default: false, required: true },
  marketingConsentAt: { type: Date },
  marketingConsentSource: { type: String, enum: ["guest_preferences"] },
  internalNotes: [{
    body: { type: String, required: true, trim: true, minlength: 2, maxlength: 500 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    createdAt: { type: Date, required: true, default: Date.now },
  }],
  updatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true, versionKey: false });
GuestCRMProfileSchema.index({ tenantId: 1, propertyId: 1, guestUserId: 1 }, { unique: true });
GuestCRMProfileSchema.index({ tenantId: 1, propertyId: 1, label: 1, updatedAt: -1 });
const GuestCRMProfile: Model<IGuestCRMProfile> = mongoose.models.GuestCRMProfile || mongoose.model<IGuestCRMProfile>("GuestCRMProfile", GuestCRMProfileSchema);
export default GuestCRMProfile;
