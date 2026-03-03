import mongoose from "mongoose";

const userModel = new mongoose.Schema(
  {
    name: { type: String, required: false },
    email: { type: String, required: true, unique: true },
    phone: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    access_token: { type: String, default: "" },
    refresh_token: { type: String, default: "" },
    isActive: { type: Boolean, required: true },
    card_number: {
      type: String,
      unique: false,
      default: "",
      trim: true,
      required: false,
    },
    role: {
      type: String,
      enum: ["customer", "admin", "super-admin"],
      default: "customer",
    },
    address: { type: String },
  },
  {
    timestamps: true,
  }
);

const User = mongoose.model("User", userModel);
export default User;
