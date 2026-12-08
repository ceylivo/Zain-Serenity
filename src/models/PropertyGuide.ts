import mongoose, { Schema, type Model } from "mongoose";

export interface IPropertyGuide {
  tenantId: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  wifi: { networkName: string; password: string; instructions: string };
  arrivalInstructions: string;
  houseRules: string;
  checkoutInstructions: string;
  emergencyContact: { label: string; phone: string };
  facilities: { name: string; hours: string; details: string }[];
  localRecommendations: { name: string; category: string; location: string; description: string }[];
  createdAt: Date;
  updatedAt: Date;
}
const PropertyGuideSchema = new Schema<IPropertyGuide>({
  tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, immutable: true },
  propertyId: { type: Schema.Types.ObjectId, ref: "Property", required: true, immutable: true },
  wifi: {
    networkName: { type: String, trim: true, maxlength: 80, default: "" },
    password: { type: String, trim: true, maxlength: 120, default: "" },
    instructions: { type: String, trim: true, maxlength: 300, default: "" },
  },
  arrivalInstructions: { type: String, trim: true, maxlength: 2000, default: "" },
  houseRules: { type: String, trim: true, maxlength: 3000, default: "" },
  checkoutInstructions: { type: String, trim: true, maxlength: 2000, default: "" },
  emergencyContact: {
    label: { type: String, trim: true, maxlength: 80, default: "" },
    phone: { type: String, trim: true, maxlength: 40, default: "" },
  },
  facilities: [{
    name: { type: String, trim: true, required: true, maxlength: 80 },
    hours: { type: String, trim: true, maxlength: 80, default: "" },
    details: { type: String, trim: true, maxlength: 300, default: "" },
  }],
  localRecommendations: [{
    name: { type: String, trim: true, required: true, maxlength: 100 },
    category: { type: String, trim: true, maxlength: 60, default: "" },
    location: { type: String, trim: true, maxlength: 160, default: "" },
    description: { type: String, trim: true, maxlength: 500, default: "" },
  }],
}, { timestamps: true, versionKey: false });
PropertyGuideSchema.index({ tenantId: 1, propertyId: 1 }, { unique: true });
const PropertyGuide: Model<IPropertyGuide> = mongoose.models.PropertyGuide || mongoose.model<IPropertyGuide>("PropertyGuide", PropertyGuideSchema);
export default PropertyGuide;
