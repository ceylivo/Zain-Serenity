import mongoose, { Schema, type Model } from "mongoose";

export interface IConversationMessage {
  tenantId: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  conversationId: mongoose.Types.ObjectId;
  senderUserId: mongoose.Types.ObjectId;
  senderRole: "guest" | "staff";
  body: string;
  readAtGuest?: Date;
  readAtStaff?: Date;
  createdAt: Date;
}

const ConversationMessageSchema = new Schema<IConversationMessage>({
  tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, immutable: true },
  propertyId: { type: Schema.Types.ObjectId, ref: "Property", required: true, immutable: true },
  conversationId: { type: Schema.Types.ObjectId, ref: "MessageConversation", required: true, immutable: true },
  senderUserId: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  senderRole: { type: String, enum: ["guest", "staff"], required: true },
  body: { type: String, required: true, trim: true, minlength: 1, maxlength: 2000 },
  readAtGuest: { type: Date },
  readAtStaff: { type: Date },
}, { timestamps: { createdAt: true, updatedAt: false }, versionKey: false });

ConversationMessageSchema.index({ tenantId: 1, propertyId: 1, conversationId: 1, createdAt: 1 });
ConversationMessageSchema.index({ tenantId: 1, propertyId: 1, conversationId: 1, senderRole: 1, readAtStaff: 1 });
ConversationMessageSchema.index({ tenantId: 1, propertyId: 1, conversationId: 1, senderRole: 1, readAtGuest: 1 });
const ConversationMessage: Model<IConversationMessage> = mongoose.models.ConversationMessage || mongoose.model<IConversationMessage>("ConversationMessage", ConversationMessageSchema);
export default ConversationMessage;
