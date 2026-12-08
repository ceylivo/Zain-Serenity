import mongoose, { Schema, type Model } from "mongoose";

export interface IPlatformFeatureFlag {
  key: string;
  description: string;
  enabled: boolean;
  rolloutPercentage: number;
  tenantAllowlist: mongoose.Types.ObjectId[];
  createdBy: mongoose.Types.ObjectId;
  updatedBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const PlatformFeatureFlagSchema = new Schema<IPlatformFeatureFlag>({
  key: { type: String, required: true, trim: true, lowercase: true, minlength: 3, maxlength: 80, match: /^[a-z][a-z0-9-]*$/ },
  description: { type: String, required: true, trim: true, minlength: 8, maxlength: 500 },
  enabled: { type: Boolean, default: false, required: true },
  rolloutPercentage: { type: Number, min: 0, max: 100, default: 0, required: true },
  tenantAllowlist: { type: [Schema.Types.ObjectId], ref: "Tenant", default: [] },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true, versionKey: false });

PlatformFeatureFlagSchema.index({ key: 1 }, { unique: true });
PlatformFeatureFlagSchema.index({ enabled: 1, updatedAt: -1 });

const PlatformFeatureFlag: Model<IPlatformFeatureFlag> =
  mongoose.models.PlatformFeatureFlag ||
  mongoose.model<IPlatformFeatureFlag>("PlatformFeatureFlag", PlatformFeatureFlagSchema);
export default PlatformFeatureFlag;
