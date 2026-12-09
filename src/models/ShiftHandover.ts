import mongoose, { Schema, type Model } from "mongoose";

export type ShiftHandoverStatus = "open" | "acknowledged" | "closed";
export interface IShiftHandover {
  tenantId: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  shiftLabel: string;
  shiftDate: string;
  summary: string;
  outstandingItems: { title: string; detail: string; priority: "low" | "normal" | "high" | "urgent"; completed: boolean }[];
  attendanceNotes: { staffName: string; status: "present" | "late" | "absent" | "leave"; note: string; recordedBy: mongoose.Types.ObjectId; recordedAt: Date }[];
  status: ShiftHandoverStatus;
  createdBy: mongoose.Types.ObjectId;
  acknowledgedBy?: mongoose.Types.ObjectId;
  acknowledgedAt?: Date;
  closedBy?: mongoose.Types.ObjectId;
  closedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}
const ShiftHandoverSchema = new Schema<IShiftHandover>({
  tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, immutable: true },
  propertyId: { type: Schema.Types.ObjectId, ref: "Property", required: true, immutable: true },
  shiftLabel: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
  shiftDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  summary: { type: String, required: true, trim: true, maxlength: 2000 },
  outstandingItems: [{ title: { type: String, required: true, trim: true, maxlength: 120 }, detail: { type: String, default: "", trim: true, maxlength: 500 }, priority: { type: String, enum: ["low", "normal", "high", "urgent"], default: "normal" }, completed: { type: Boolean, default: false } }],
  attendanceNotes: [{ staffName: { type: String, required: true, trim: true, maxlength: 80 }, status: { type: String, enum: ["present", "late", "absent", "leave"], required: true }, note: { type: String, trim: true, maxlength: 300, default: "" }, recordedBy: { type: Schema.Types.ObjectId, ref: "User", required: true }, recordedAt: { type: Date, required: true } }],
  status: { type: String, enum: ["open", "acknowledged", "closed"], default: "open", required: true },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  acknowledgedBy: { type: Schema.Types.ObjectId, ref: "User" },
  acknowledgedAt: { type: Date },
  closedBy: { type: Schema.Types.ObjectId, ref: "User" },
  closedAt: { type: Date },
}, { timestamps: true, versionKey: false });
ShiftHandoverSchema.index({ tenantId: 1, propertyId: 1, shiftDate: -1, status: 1 });
ShiftHandoverSchema.index({ tenantId: 1, propertyId: 1, createdAt: -1 });
const ShiftHandover: Model<IShiftHandover> = mongoose.models.ShiftHandover || mongoose.model<IShiftHandover>("ShiftHandover", ShiftHandoverSchema);
export default ShiftHandover;
