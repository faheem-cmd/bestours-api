import mongoose from "mongoose";
import crypto from "crypto";
import dotenv from "dotenv";

import { encryptPassword } from "./services/MiscServices.js";
import User from "./model/auth/user.model.js";

dotenv.config();

const run = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    const exists = await User.findOne({ role: "super-admin" });
    if (exists) {
      process.exit(0);
    }

    // 🔐 Generate strong random password
    const plainPassword = crypto.randomBytes(16).toString("hex"); // 32 chars

    const hashedPassword = await encryptPassword(plainPassword);

    await User.create({
      name: "Super Admin",
      email: "superadmin@bestours.in",
      phone: "9999999999",
      password: hashedPassword,
      role: "super-admin",
      isActive: true,
    });

    // e174863b6ba467f7fc70332668c052ac;

    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
};

run();
