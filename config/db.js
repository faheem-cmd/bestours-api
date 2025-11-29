import mongoose from "mongoose";

mongoose.set("strictQuery", false); // 👈 add this line

export const mongo = async (url) => {
  try {
    mongoose.Promise = global.Promise;
    await mongoose.connect(url, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log("✅ MongoDB connected successfully");
  } catch (error) {
    console.error("❌ MongoDB connection error:", error.message);
    process.exit(1);
  }
};
