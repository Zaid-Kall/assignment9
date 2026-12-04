import mongoose from "mongoose";
import { cleanJSON } from "./toJSON.js";

export const ROLES = ["user", "admin"];

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: [true, "email is required"],
      trim: true,
      lowercase: true,
      unique: true,
      maxLength: [254, "email is too long"],
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "email is not valid"],
    },
    // select: false keeps the hash out of every query unless asked for
    passwordHash: {
      type: String,
      required: [true, "passwordHash is required"],
      select: false,
    },
    role: {
      type: String,
      enum: {
        values: ROLES,
        message: `role must be one of: ${ROLES.join(", ")}`,
      },
      default: "user",
    },
  },
  {
    timestamps: true,
    toJSON: { transform: cleanJSON },
  }
);

export default mongoose.model("User", userSchema);