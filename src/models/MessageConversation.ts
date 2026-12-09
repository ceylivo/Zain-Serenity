import mongoose, { Schema, type Model } from "mongoose";

export interface IMessageConversation {
  tenantId: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  guestUserId: mongoose.Types.ObjectId;
  bookingId?: mongoose.Types.ObjectId;
  subject: string;
  status: "open" | "closed";
  lastMessageAt: Date;
  lastMessagePreview: string;
  assignedTo?: mongoose.Types.ObjectId;
  internalNotes: { body: string; createdBy: mongoose.Types.ObjectId; createdAt: Date }[];
  lastRespondedAt?: Date;
  firstStaffResponseAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const MessageConversationSchema = new Schema<IMessageConversation>({
  tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, immutable: true },
  propertyId: { type: Schema.Types.ObjectId, ref: "Property", required: true, immutable: true },
  guestUserId: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  bookingId: { type: Schema.Types.ObjectId, ref: "Booking" },
  subject: { type: String, trim: true, maxlength: 120, default: "Stay enquiry" },
  status: { type: String, enum: ["open", "closed"], default: "open", index: true },
  lastMessageAt: { type: Date, required: true, default: Date.now, index: true },
  lastMessagePreview: { type: String, maxlength: 180, default: "" },
  assignedTo: { type: Schema.Types.ObjectId, ref: "User" },
  internalNotes: [{ body: { type: String, required: true, trim: true, maxlength: 1000 }, createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true }, createdAt: { type: Date, required: true, default: Date.now } }],
  lastRespondedAt: { type: Date },
  firstStaffResponseAt: { type: Date },
}, { timestamps: true, versionKey: false });

MessageConversationSchema.index({ tenantId: 1, propertyId: 1, lastMessageAt: -1 });
MessageConversationSchema.index({ guestUserId: 1, lastMessageAt: -1 });
MessageConversationSchema.index({ tenantId: 1, propertyId: 1, assignedTo: 1, status: 1, lastMessageAt: -1 });
const MessageConversation: Model<IMessageConversation> = mongoose.models.MessageConversation || mongoose.model<IMessageConversation>("MessageConversation", MessageConversationSchema);
export default MessageConversation;
