import mongoose, { Schema, type Model } from "mongoose";
export type StaffAttendanceStatus = "open" | "closed";
export interface IStaffAttendance {
  tenantId: mongoose.Types.ObjectId; propertyId: mongoose.Types.ObjectId; membershipId: mongoose.Types.ObjectId; userId: mongoose.Types.ObjectId;
  shiftDate: string; timezone: string; clockInAt: Date; clockOutAt?: Date; durationMinutes?: number;
  clockInNote: string; clockOutNote: string; status: StaffAttendanceStatus; createdAt: Date; updatedAt: Date;
}
const StaffAttendanceSchema = new Schema<IStaffAttendance>({
  tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, immutable: true },
  propertyId: { type: Schema.Types.ObjectId, ref: "Property", required: true, immutable: true },
  membershipId: { type: Schema.Types.ObjectId, ref: "Membership", required: true, immutable: true },
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  shiftDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  timezone: { type: String, required: true, maxlength: 80 },
  clockInAt: { type: Date, required: true, immutable: true },
  clockOutAt: { type: Date }, durationMinutes: { type: Number, min: 0, max: 1440 },
  clockInNote: { type: String, trim: true, maxlength: 300, default: "" },
  clockOutNote: { type: String, trim: true, maxlength: 300, default: "" },
  status: { type: String, enum: ["open", "closed"], required: true, default: "open" },
}, { timestamps: true, versionKey: false });
StaffAttendanceSchema.index({ tenantId: 1, propertyId: 1, userId: 1 }, { unique: true, partialFilterExpression: { status: "open" }, name: "one_open_shift_per_staff_property" });
StaffAttendanceSchema.index({ tenantId: 1, propertyId: 1, shiftDate: -1, clockInAt: -1 });
StaffAttendanceSchema.index({ tenantId: 1, propertyId: 1, userId: 1, clockInAt: -1 });
const StaffAttendance: Model<IStaffAttendance> = mongoose.models.StaffAttendance || mongoose.model<IStaffAttendance>("StaffAttendance", StaffAttendanceSchema);
export default StaffAttendance;
