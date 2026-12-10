import mongoose, { Schema, type Model } from "mongoose";

export interface IPlatformAbuseSignal {
  key: string;
  scope: string;
  subjectHash: string;
  blockedCount: number;
  firstSeen: Date;
  lastSeen: Date;
  expiresAt: Date;
}

const PlatformAbuseSignalSchema = new Schema<IPlatformAbuseSignal>({
  key: { type: String, required: true, maxlength: 64 },
  scope: { type: String, required: true, trim: true, maxlength: 64, index: true },
  subjectHash: { type: String, required: true, maxlength: 64 },
  blockedCount: { type: Number, required: true, min: 1, default: 1 },
  firstSeen: { type: Date, required: true },
  lastSeen: { type: Date, required: true, index: true },
  expiresAt: { type: Date, required: true },
}, { versionKey: false });

PlatformAbuseSignalSchema.index({ key: 1 }, { unique: true, name: "platform_abuse_signal_key_unique" });
PlatformAbuseSignalSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "platform_abuse_signal_expiry_ttl" });
PlatformAbuseSignalSchema.index({ blockedCount: -1, lastSeen: -1 });

const PlatformAbuseSignal: Model<IPlatformAbuseSignal> = mongoose.models.PlatformAbuseSignal || mongoose.model<IPlatformAbuseSignal>("PlatformAbuseSignal", PlatformAbuseSignalSchema);
export default PlatformAbuseSignal;
