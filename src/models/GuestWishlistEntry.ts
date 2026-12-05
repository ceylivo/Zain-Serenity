import mongoose, { Schema, type Model } from "mongoose";

export interface IGuestWishlistEntry {
  userId: mongoose.Types.ObjectId;
  tenantId: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  createdAt: Date;
}

const GuestWishlistEntrySchema = new Schema<IGuestWishlistEntry>({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, immutable: true },
  propertyId: { type: Schema.Types.ObjectId, ref: "Property", required: true, immutable: true },
}, { timestamps: { createdAt: true, updatedAt: false }, versionKey: false });

GuestWishlistEntrySchema.index({ userId: 1, tenantId: 1, propertyId: 1 }, { unique: true });
GuestWishlistEntrySchema.index({ userId: 1, createdAt: -1 });
const GuestWishlistEntry: Model<IGuestWishlistEntry> = mongoose.models.GuestWishlistEntry || mongoose.model<IGuestWishlistEntry>("GuestWishlistEntry", GuestWishlistEntrySchema);
export default GuestWishlistEntry;
