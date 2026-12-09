import mongoose, { Schema, type Model } from "mongoose";

export interface IGuestWishlistShare {
  userId: mongoose.Types.ObjectId;
  title: string;
  shareTokenHash: string;
  propertyRefs: { tenantId: mongoose.Types.ObjectId; propertyId: mongoose.Types.ObjectId }[];
  expiresAt: Date;
  createdAt: Date;
}

const GuestWishlistShareSchema = new Schema<IGuestWishlistShare>({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  title: { type: String, required: true, trim: true, maxlength: 80 },
  shareTokenHash: { type: String, required: true, unique: true, select: false },
  propertyRefs: [{
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true },
    propertyId: { type: Schema.Types.ObjectId, ref: "Property", required: true },
  }],
  expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
}, { timestamps: { createdAt: true, updatedAt: false }, versionKey: false });

GuestWishlistShareSchema.index({ userId: 1, createdAt: -1 });
GuestWishlistShareSchema.index({ shareTokenHash: 1 }, { unique: true });
const GuestWishlistShare: Model<IGuestWishlistShare> = mongoose.models.GuestWishlistShare || mongoose.model<IGuestWishlistShare>("GuestWishlistShare", GuestWishlistShareSchema);
export default GuestWishlistShare;
