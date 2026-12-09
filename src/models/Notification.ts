import mongoose, { Schema, type Model } from "mongoose";

export const NOTIFICATION_TYPES = [
  "booking_created",
  "booking_confirmed",
  "payment_updated",
  "payment_proof_submitted",
  "message_received",
  "review_reminder",
  "stay_arrival_reminder",
  "stay_checkout_reminder",
  "system",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface IUserNotification {
  recipientUserId: mongoose.Types.ObjectId;
  tenantId?: mongoose.Types.ObjectId;
  propertyId?: mongoose.Types.ObjectId;
  type: NotificationType;
  title: string;
  body: string;
  href: string;
  dedupeKey?: string;
  readAt?: Date;
  createdAt: Date;
}

const NotificationSchema = new Schema<IUserNotification>({
  recipientUserId: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true, index: true },
  tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", immutable: true },
  propertyId: { type: Schema.Types.ObjectId, ref: "Property", immutable: true },
  type: { type: String, enum: NOTIFICATION_TYPES, required: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  body: { type: String, required: true, trim: true, maxlength: 500 },
  href: { type: String, required: true, maxlength: 500, validate: (value: string) => value.startsWith("/") },
  dedupeKey: { type: String, maxlength: 180 },
  readAt: { type: Date },
}, { timestamps: { createdAt: true, updatedAt: false }, versionKey: false });

NotificationSchema.index({ recipientUserId: 1, createdAt: -1 });
NotificationSchema.index({ recipientUserId: 1, readAt: 1, createdAt: -1 });
NotificationSchema.index(
  { tenantId: 1, propertyId: 1, recipientUserId: 1, dedupeKey: 1 },
  { unique: true, partialFilterExpression: { dedupeKey: { $type: "string" } } },
);

const Notification: Model<IUserNotification> = mongoose.models.Notification ||
  mongoose.model<IUserNotification>("Notification", NotificationSchema);
export default Notification;
