import mongoose, { Schema, type Model } from "mongoose";

export interface IRateLimitBucket {
  key: string;
  windowStart: Date;
  count: number;
  expiresAt: Date;
}

const RateLimitBucketSchema = new Schema<IRateLimitBucket>({
  key: { type: String, required: true, maxlength: 64 },
  windowStart: { type: Date, required: true },
  count: { type: Number, required: true, min: 0, default: 0 },
  expiresAt: { type: Date, required: true },
}, { versionKey: false });

RateLimitBucketSchema.index({ key: 1, windowStart: 1 }, { unique: true, name: "rate_limit_key_window_unique" });
RateLimitBucketSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "rate_limit_expiry_ttl" });

const RateLimitBucket: Model<IRateLimitBucket> =
  mongoose.models.RateLimitBucket || mongoose.model<IRateLimitBucket>("RateLimitBucket", RateLimitBucketSchema);

export default RateLimitBucket;
