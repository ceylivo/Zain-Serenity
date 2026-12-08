import mongoose, { Schema, type Model } from "mongoose";

export type PlatformIncidentSeverity = "low" | "medium" | "high" | "critical";
export type PlatformIncidentStatus = "investigating" | "identified" | "monitoring" | "resolved";
export interface IPlatformIncident {
  title: string;
  description: string;
  affectedService: string;
  severity: PlatformIncidentSeverity;
  status: PlatformIncidentStatus;
  updates: { body: string; actorId: mongoose.Types.ObjectId; createdAt: Date }[];
  createdBy: mongoose.Types.ObjectId;
  updatedBy: mongoose.Types.ObjectId;
  resolvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}
const PlatformIncidentSchema = new Schema<IPlatformIncident>({
  title: { type: String, required: true, trim: true, minlength: 4, maxlength: 120 },
  description: { type: String, required: true, trim: true, minlength: 10, maxlength: 3000 },
  affectedService: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
  severity: { type: String, enum: ["low", "medium", "high", "critical"], required: true, index: true },
  status: { type: String, enum: ["investigating", "identified", "monitoring", "resolved"], default: "investigating", required: true, index: true },
  updates: [{ body: { type: String, required: true, trim: true, minlength: 2, maxlength: 1000 }, actorId: { type: Schema.Types.ObjectId, ref: "User", required: true }, createdAt: { type: Date, required: true, default: Date.now } }],
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  resolvedAt: { type: Date },
}, { timestamps: true, versionKey: false });
PlatformIncidentSchema.index({ status: 1, severity: -1, createdAt: -1 });
PlatformIncidentSchema.index({ createdAt: -1 });
const PlatformIncident: Model<IPlatformIncident> = mongoose.models.PlatformIncident || mongoose.model<IPlatformIncident>("PlatformIncident", PlatformIncidentSchema);
export default PlatformIncident;
