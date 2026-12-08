import mongoose, { Schema, type Model } from "mongoose";

export interface IBookingGroup {
  tenantId: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  groupReference: string;
  guestUserId: string;
  bookingIds: mongoose.Types.ObjectId[];
  checkIn: Date;
  checkOut: Date;
  currency: string;
  totalPrice: number;
  guests: number;
  children: number;
  status: "active" | "cancelled" | "completed";
  createdByUserId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}
const BookingGroupSchema = new Schema<IBookingGroup>({
  tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, immutable: true },
  propertyId: { type: Schema.Types.ObjectId, ref: "Property", required: true, immutable: true },
  groupReference: { type: String, required: true, uppercase: true, trim: true, maxlength: 24 },
  guestUserId: { type: String, required: true, index: true },
  bookingIds: [{ type: Schema.Types.ObjectId, ref: "Booking", required: true }],
  checkIn: { type: Date, required: true },
  checkOut: { type: Date, required: true },
  currency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },
  totalPrice: { type: Number, required: true, min: 0 },
  guests: { type: Number, required: true, min: 1 },
  children: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ["active", "cancelled", "completed"], default: "active", index: true },
  createdByUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true, versionKey: false });
BookingGroupSchema.index({ tenantId: 1, propertyId: 1, groupReference: 1 }, { unique: true });
BookingGroupSchema.index({ tenantId: 1, propertyId: 1, guestUserId: 1, checkIn: 1 });
const BookingGroup: Model<IBookingGroup> = mongoose.models.BookingGroup || mongoose.model<IBookingGroup>("BookingGroup", BookingGroupSchema);
export default BookingGroup;
