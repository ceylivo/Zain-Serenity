import mongoose, { Schema, type Model } from "mongoose";

export const FINANCIAL_ENTRY_TYPES = ["income", "expense", "cash_in", "cash_out"] as const;
export type FinancialEntryType = (typeof FINANCIAL_ENTRY_TYPES)[number];

export interface IFinancialEntry {
  tenantId: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  entryType: FinancialEntryType;
  category: string;
  description: string;
  amount: number;
  currency: string;
  paymentMethod?: string;
  reference?: string;
  occurredAt: Date;
  idempotencyKey: string;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
}

const FinancialEntrySchema = new Schema<IFinancialEntry>({
  tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, immutable: true },
  propertyId: { type: Schema.Types.ObjectId, ref: "Property", required: true, immutable: true },
  entryType: { type: String, enum: FINANCIAL_ENTRY_TYPES, required: true, immutable: true },
  category: { type: String, required: true, trim: true, minlength: 2, maxlength: 60, immutable: true },
  description: { type: String, required: true, trim: true, minlength: 2, maxlength: 500, immutable: true },
  amount: { type: Number, required: true, min: 0.01, max: 1000000000, immutable: true },
  currency: { type: String, required: true, uppercase: true, match: /^[A-Z]{3}$/, immutable: true },
  paymentMethod: { type: String, trim: true, maxlength: 40, immutable: true },
  reference: { type: String, trim: true, maxlength: 120, immutable: true },
  occurredAt: { type: Date, required: true, immutable: true },
  idempotencyKey: { type: String, required: true, maxlength: 128, immutable: true },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
}, { timestamps: { createdAt: true, updatedAt: false }, versionKey: false });

FinancialEntrySchema.index({ tenantId: 1, propertyId: 1, occurredAt: -1 });
FinancialEntrySchema.index({ tenantId: 1, propertyId: 1, entryType: 1, occurredAt: -1 });
FinancialEntrySchema.index({ tenantId: 1, propertyId: 1, idempotencyKey: 1 }, { unique: true });

const FinancialEntry: Model<IFinancialEntry> = mongoose.models.FinancialEntry || mongoose.model<IFinancialEntry>("FinancialEntry", FinancialEntrySchema);
export default FinancialEntry;
