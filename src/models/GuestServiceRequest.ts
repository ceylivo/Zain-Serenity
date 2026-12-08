import mongoose, { Schema, type Model } from "mongoose";

export const GUEST_REQUEST_CATEGORIES = ["housekeeping", "maintenance", "amenity", "arrival", "checkout", "booking_change", "other"] as const;
export const GUEST_REQUEST_STATUSES = ["open", "in_progress", "resolved", "closed"] as const;
export type GuestRequestCategory = (typeof GUEST_REQUEST_CATEGORIES)[number];
export interface GuestRequestedChanges { kind: "date_change" | "guest_change" | "room_change" | "cancellation"; checkIn?: Date; checkOut?: Date; guests?: number; children?: number; roomPreference?: string; reason?: string; }
export type GuestRequestStatus = (typeof GUEST_REQUEST_STATUSES)[number];

export interface IGuestServiceRequest {
  tenantId: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  bookingId: mongoose.Types.ObjectId;
  guestUserId: string;
  category: GuestRequestCategory;
  title: string;
  description: string;
  requestedChanges?: GuestRequestedChanges;
  status: GuestRequestStatus;
  assignedTo?: mongoose.Types.ObjectId;
  statusHistory: { status: GuestRequestStatus; changedBy: string; changedAt: Date; note?: string }[];
  createdAt: Date;
  updatedAt: Date;
}

const GuestServiceRequestSchema = new Schema<IGuestServiceRequest>({
  tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, immutable: true },
  propertyId: { type: Schema.Types.ObjectId, ref: "Property", required: true, immutable: true },
  bookingId: { type: Schema.Types.ObjectId, ref: "Booking", required: true, immutable: true },
  guestUserId: { type: String, required: true, immutable: true, index: true },
  category: { type: String, enum: GUEST_REQUEST_CATEGORIES, required: true },
  title: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
  description: { type: String, default: "", trim: true, maxlength: 1500 },
  requestedChanges: { kind: { type: String, enum: ["date_change", "guest_change", "room_change", "cancellation"] }, checkIn: Date, checkOut: Date, guests: { type: Number, min: 1, max: 50 }, children: { type: Number, min: 0, max: 50 }, roomPreference: { type: String, trim: true, maxlength: 120 }, reason: { type: String, trim: true, maxlength: 500 } },
  status: { type: String, enum: GUEST_REQUEST_STATUSES, default: "open", required: true, index: true },
  assignedTo: { type: Schema.Types.ObjectId, ref: "User" },
  statusHistory: [{ status: { type: String, enum: GUEST_REQUEST_STATUSES, required: true }, changedBy: { type: String, required: true, maxlength: 64 }, changedAt: { type: Date, required: true }, note: { type: String, trim: true, maxlength: 500 } }],
}, { timestamps: true, versionKey: false });

GuestServiceRequestSchema.index({ tenantId: 1, propertyId: 1, status: 1, createdAt: -1 });
GuestServiceRequestSchema.index({ bookingId: 1, guestUserId: 1, createdAt: -1 });
GuestServiceRequestSchema.index({ tenantId: 1, propertyId: 1, assignedTo: 1, status: 1 });

const GuestServiceRequest: Model<IGuestServiceRequest> =
  mongoose.models.GuestServiceRequest ||
  mongoose.model<IGuestServiceRequest>("GuestServiceRequest", GuestServiceRequestSchema);
export default GuestServiceRequest;
