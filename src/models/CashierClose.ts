import mongoose, { Schema, type Model } from "mongoose";

export interface ICashierClose {
  tenantId: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  shiftDate: string;
  shiftLabel: string;
  currency: string;
  minorUnitDigits: number;
  openingFloatMinor: number;
  cashInMinor: number;
  cashOutMinor: number;
  expectedClosingMinor: number;
  countedClosingMinor: number;
  varianceMinor: number;
  notes?: string;
  idempotencyKey: string;
  closedBy: mongoose.Types.ObjectId;
  closedAt: Date;
  createdAt: Date;
}
const CashierCloseSchema = new Schema<ICashierClose>({
  tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, immutable: true },
  propertyId: { type: Schema.Types.ObjectId, ref: "Property", required: true, immutable: true },
  shiftDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/, immutable: true },
  shiftLabel: { type: String, required: true, trim: true, minlength: 2, maxlength: 60, immutable: true },
  currency: { type: String, required: true, uppercase: true, match: /^[A-Z]{3}$/, immutable: true },
  minorUnitDigits: { type: Number, required: true, min: 0, max: 3, immutable: true },
  openingFloatMinor: { type: Number, required: true, min: 0, immutable: true },
  cashInMinor: { type: Number, required: true, min: 0, immutable: true },
  cashOutMinor: { type: Number, required: true, min: 0, immutable: true },
  expectedClosingMinor: { type: Number, required: true, immutable: true },
  countedClosingMinor: { type: Number, required: true, min: 0, immutable: true },
  varianceMinor: { type: Number, required: true, immutable: true },
  notes: { type: String, trim: true, maxlength: 1000, immutable: true },
  idempotencyKey: { type: String, required: true, maxlength: 128, immutable: true },
  closedBy: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  closedAt: { type: Date, required: true, immutable: true },
}, { timestamps: { createdAt: true, updatedAt: false }, versionKey: false });
CashierCloseSchema.index({ tenantId: 1, propertyId: 1, shiftDate: -1, createdAt: -1 });
CashierCloseSchema.index({ tenantId: 1, propertyId: 1, shiftDate: 1, shiftLabel: 1, currency: 1 }, { unique: true });
CashierCloseSchema.index({ tenantId: 1, propertyId: 1, idempotencyKey: 1 }, { unique: true });
const CashierClose: Model<ICashierClose> = mongoose.models.CashierClose || mongoose.model<ICashierClose>("CashierClose", CashierCloseSchema);
export default CashierClose;
