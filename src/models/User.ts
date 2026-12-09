import mongoose, { Schema, Document, Model } from "mongoose";

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash?: string;
  role: "admin" | "customer";
  platformRole?: "owner" | "maintainer";
  isVerified: boolean;
  verificationToken?: string;
  verificationTokenExpiry?: number;
  resetToken?: string;
  resetTokenExpiry?: number;
  tokenVersion: number;
  lastLogin?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    passwordHash: { type: String, required: false },
    role: { type: String, enum: ["admin", "customer"], default: "customer" },
    platformRole: { type: String, enum: ["owner", "maintainer"], default: undefined, index: true },
    isVerified: { type: Boolean, default: false },
    verificationToken: { type: String },
    verificationTokenExpiry: { type: Number },
    resetToken: { type: String },
    resetTokenExpiry: { type: Number },
    // Incremented on credential changes to revoke previously issued JWT sessions.
    tokenVersion: { type: Number, default: 0, min: 0 },
    lastLogin: { type: Date },
  },
  { timestamps: true }
);

const User: Model<IUser> =
  mongoose.models.User || mongoose.model<IUser>("User", UserSchema);

export default User;
