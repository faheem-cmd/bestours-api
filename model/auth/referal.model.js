import mongoose from "mongoose";

const referralSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    guestName: {
      type: String,
      required: true,
      trim: true,
    },

    travelDate: {
      type: Date,
      required: true,
    },

    package: {
      type: String,
      required: true,
      trim: true,
    },

    numberOfMembers: {
      type: Number,
      required: true,
      min: 1,
    },

    contactNumber: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { timestamps: true }
);

const Referral = mongoose.model("Referral", referralSchema);
export default Referral;
