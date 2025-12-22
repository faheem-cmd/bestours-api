import mongoose from "mongoose";

const offerSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    offerPercentage: { type: Number, default: 0 },
    addAmountToWallet: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const Offer = mongoose.model("Offer", offerSchema);
