// import mongoose from "mongoose";

// const PackageSchema = new mongoose.Schema(
//   {
//     userId: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "User",
//       required: true,
//     },
//     guestId: { type: String },
//     salesPerson: {
//       type: String,
//       required: true,
//     },
//     destination: {
//       type: String,
//       required: true,
//       trim: true,
//     },
//     typeOfGroup: {
//       type: String,
//     },
//     numberOfRooms: {
//       type: Number,
//       required: true,
//       min: 1,
//     },
//     duration: {
//       type: String,
//       required: true,
//     },
//     transpotation: {
//       type: String,
//     },
//     meals: {
//       type: String,
//     },
//     hotels: {
//       type: String,
//     },
//     numberOfMembers: {
//       type: String,
//       required: true,
//     },

//     packageAmount: {
//       type: Number,
//       required: true,
//     },

//     advanceAmount: {
//       type: Number,
//       default: 0,
//     },

//     balanceAmount: {
//       type: Number,
//       default: 0,
//       //   default: function () {
//       //     return this.packageAmount - this.advanceAmount;
//       //   },
//     },

//     balanceCutoffDate: {
//       type: Date,
//     },

//     travelStartDate: {
//       type: Date,
//       required: true,
//     },
//     travelEndDate: {
//       type: Date,
//       required: true,
//     },

//     specialNote: {
//       type: String,
//       default: "",
//     },
//     balanceAmount: {
//       type: Number,
//       default: 0,
//       //   default: function () {
//       //     return this.packageAmount - this.advanceAmount;
//       //   },
//     },
//     tac: {
//       type: Number,
//       default: 0,
//       //   default: function () {
//       //     return this.packageAmount - this.advanceAmount;
//       //   },
//     },
//   },
//   { timestamps: true }
// );

// PackageSchema.index({ travelStartDate: 1, userId: 1 });
// const Package = mongoose.model("Package", PackageSchema);
// export default Package;

import mongoose from "mongoose";

const PackageSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    guestId: { type: String },

    salesPerson: {
      type: String,
      required: true,
    },

    // New field
    leadDate: {
      type: Date,
      default: null,
    },
    destination: {
      type: String,
      required: true,
      trim: true,
    },

    typeOfGroup: {
      type: String,
    },

    numberOfRooms: {
      type: Number,
      required: true,
      min: 1,
    },

    duration: {
      type: String,
      required: true,
    },

    transpotation: {
      type: String,
    },

    meals: {
      type: String,
    },

    hotels: {
      type: String,
    },

    numberOfMembers: {
      type: String,
      required: true,
    },

    packageAmount: {
      type: Number,
      required: true,
    },

    advanceAmount: {
      type: Number,
      default: 0,
    },

    balanceAmount: {
      type: Number,
      default: 0,
    },

    balanceCutoffDate: {
      type: Date,
    },

    travelStartDate: {
      type: Date,
      required: true,
    },

    travelEndDate: {
      type: Date,
      required: true,
    },

    specialNote: {
      type: String,
      default: "",
    },

    tac: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

PackageSchema.index({ travelStartDate: 1, userId: 1 });
PackageSchema.index({ leadDate: 1, userId: 1 });

const Package = mongoose.model("Package", PackageSchema);
export default Package;
