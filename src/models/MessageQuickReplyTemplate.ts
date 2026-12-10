import mongoose, { Schema, type Model } from "mongoose";
export interface IMessageQuickReplyTemplate {
  tenantId: mongoose.Types.ObjectId; propertyId: mongoose.Types.ObjectId; title: string; body: string;
  active: boolean; createdBy: mongoose.Types.ObjectId; updatedBy: mongoose.Types.ObjectId; createdAt: Date; updatedAt: Date;
}
const MessageQuickReplyTemplateSchema = new Schema<IMessageQuickReplyTemplate>({
  tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, immutable: true },
  propertyId: { type: Schema.Types.ObjectId, ref: "Property", required: true, immutable: true },
  title: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
  body: { type: String, required: true, trim: true, minlength: 2, maxlength: 600 },
  active: { type: Boolean, default: true, required: true },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true, versionKey: false });
MessageQuickReplyTemplateSchema.index({ tenantId: 1, propertyId: 1, active: 1, updatedAt: -1 });
const MessageQuickReplyTemplate: Model<IMessageQuickReplyTemplate> = mongoose.models.MessageQuickReplyTemplate || mongoose.model<IMessageQuickReplyTemplate>("MessageQuickReplyTemplate", MessageQuickReplyTemplateSchema);
export default MessageQuickReplyTemplate;
