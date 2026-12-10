import mongoose, { Schema, type Model } from "mongoose";

export const MAINTENANCE_PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export const MAINTENANCE_STATUSES = ["open", "in_progress", "blocked", "completed", "cancelled"] as const;
export const MAINTENANCE_CATEGORIES = ["plumbing", "electrical", "hvac", "appliance", "furniture", "safety", "cleaning", "other"] as const;
export type MaintenancePriority = (typeof MAINTENANCE_PRIORITIES)[number];
export type MaintenanceStatus = (typeof MAINTENANCE_STATUSES)[number];

export interface IMaintenanceWorkOrder {
  tenantId: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  physicalRoomId?: mongoose.Types.ObjectId;
  title: string;
  description: string;
  category: (typeof MAINTENANCE_CATEGORIES)[number];
  estimatedCostMinor?: number;
  actualCostMinor?: number;
  costCurrency: string;
  issueFingerprint: string;
  repeatIssueCount: number;
  relatedWorkOrderIds: mongoose.Types.ObjectId[];
  media: { phase: "before" | "after"; url: string; publicId: string; mimeType: string; sizeBytes: number; uploadedBy: mongoose.Types.ObjectId; uploadedAt: Date }[];
  resolutionNotes?: string;
  resolutionApprovedAt?: Date;
  resolutionApprovedBy?: mongoose.Types.ObjectId;
  priority: MaintenancePriority;
  status: MaintenanceStatus;
  dueAt?: Date;
  dueSoonAlertedFor?: Date;
  overdueAlertedFor?: Date;
  assignedTo?: mongoose.Types.ObjectId;
  createdBy: mongoose.Types.ObjectId;
  completedAt?: Date;
  statusHistory: { status: MaintenanceStatus; changedBy: mongoose.Types.ObjectId; changedAt: Date; note?: string }[];
  createdAt: Date;
  updatedAt: Date;
}

const MaintenanceWorkOrderSchema = new Schema<IMaintenanceWorkOrder>({
  tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, immutable: true },
  propertyId: { type: Schema.Types.ObjectId, ref: "Property", required: true, immutable: true },
  physicalRoomId: { type: Schema.Types.ObjectId, ref: "PhysicalRoom" },
  title: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
  description: { type: String, default: "", trim: true, maxlength: 2000 },
  category: { type: String, enum: MAINTENANCE_CATEGORIES, default: "other", required: true, index: true },
  estimatedCostMinor: { type: Number, min: 0, validate: Number.isSafeInteger },
  actualCostMinor: { type: Number, min: 0, validate: Number.isSafeInteger },
  costCurrency: { type: String, uppercase: true, trim: true, minlength: 3, maxlength: 3, default: "PKR", required: true },
  issueFingerprint: { type: String, trim: true, maxlength: 220, default: "" },
  repeatIssueCount: { type: Number, min: 0, default: 0, required: true },
  relatedWorkOrderIds: [{ type: Schema.Types.ObjectId, ref: "MaintenanceWorkOrder" }],
  media: [{ phase: { type: String, enum: ["before", "after"], required: true }, url: { type: String, required: true, maxlength: 2048 }, publicId: { type: String, required: true, maxlength: 240 }, mimeType: { type: String, enum: ["image/jpeg", "image/png", "image/webp"], required: true }, sizeBytes: { type: Number, required: true, min: 1, max: 5242880 }, uploadedBy: { type: Schema.Types.ObjectId, ref: "User", required: true }, uploadedAt: { type: Date, required: true } }],
  resolutionNotes: { type: String, trim: true, maxlength: 1000 },
  resolutionApprovedAt: { type: Date },
  resolutionApprovedBy: { type: Schema.Types.ObjectId, ref: "User" },
  priority: { type: String, enum: MAINTENANCE_PRIORITIES, default: "normal", required: true },
  status: { type: String, enum: MAINTENANCE_STATUSES, default: "open", required: true, index: true },
  dueAt: { type: Date },
  dueSoonAlertedFor: { type: Date },
  overdueAlertedFor: { type: Date },
  assignedTo: { type: Schema.Types.ObjectId, ref: "User" },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  completedAt: { type: Date },
  statusHistory: [{ status: { type: String, enum: MAINTENANCE_STATUSES, required: true }, changedBy: { type: Schema.Types.ObjectId, ref: "User", required: true }, changedAt: { type: Date, required: true }, note: { type: String, trim: true, maxlength: 500 } }],
}, { timestamps: true, versionKey: false });

MaintenanceWorkOrderSchema.index({ tenantId: 1, propertyId: 1, status: 1, priority: 1, dueAt: 1 });
MaintenanceWorkOrderSchema.index({ status: 1, dueAt: 1, _id: 1 });
MaintenanceWorkOrderSchema.index({ tenantId: 1, propertyId: 1, physicalRoomId: 1, createdAt: -1 });
MaintenanceWorkOrderSchema.index({ tenantId: 1, propertyId: 1, physicalRoomId: 1, dueAt: 1 });
MaintenanceWorkOrderSchema.index({ tenantId: 1, propertyId: 1, issueFingerprint: 1, createdAt: -1 });

const MaintenanceWorkOrder: Model<IMaintenanceWorkOrder> =
  mongoose.models.MaintenanceWorkOrder ||
  mongoose.model<IMaintenanceWorkOrder>("MaintenanceWorkOrder", MaintenanceWorkOrderSchema);

export default MaintenanceWorkOrder;
