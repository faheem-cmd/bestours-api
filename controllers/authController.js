import User from "../model/auth/user.model.js";
import Jwt from "jsonwebtoken";
import { checkPassword, encryptPassword } from "../services/MiscServices.js";
// import redis from "../config/redis.js";
import { Offer } from "../model/auth/offer.model.js";
import mongoose from "mongoose";
import Package from "../model/auth/package.model.js";
import nodemailer from "nodemailer";
import Otp from "../model/auth/otp.model.js";
import Referral from "../model/auth/referal.model.js";
import { OAuth2Client } from "google-auth-library";
import PDFDocument from "pdfkit";
import { fileURLToPath } from "url";
import { dirname } from "path";
import fs from "fs";
import path from "path";
import axios from "axios";

const GOOGLE_CLIENT_ID =
  "785973648266-a64i60lt38cgchko1vgcqbcrpks478ip.apps.googleusercontent.com";

const client = new OAuth2Client(GOOGLE_CLIENT_ID);

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// export const signUp = async (req, res) => {
//   const { name, email, phone, password, isAdmin, card_number } = req.body;

//   try {
//     // Encrypt password
//     const encryptedPassword = await encryptPassword(password);

//     // Check if user already exists by phone or email
//     const existingUser = await User.findOne({
//       $or: [{ phone }, { email }],
//     });

//     if (existingUser) {
//       return res.status(400).json({
//         success: false,
//         message: `User with this ${
//           existingUser.email === email
//             ? "email"
//             : existingUser.phone
//             ? "phone"
//             : "card number"
//         } already registered.`,
//       });
//     }

//     // Create new user (no image field here)
//     const newUser = new User({
//       name,
//       email,
//       phone,
//       card_number,
//       password: encryptedPassword,
//       isAdmin: isAdmin || false,
//       isActive: true,
//     });

//     const savedUser = await newUser.save();
//     // await redis.del("users_list");

//     return res.status(201).json({
//       success: true,
//       message: "User registered successfully",
//       data: savedUser,
//     });
//   } catch (error) {
//     return res.status(500).json({
//       success: false,
//       message: error.message || "Something went wrong during registration",
//     });
//   }
// };

export const signUp = async (req, res) => {
  const userId = req.user.userId; // logged-in user
  const { name, email, phone, password, role, card_number, address } = req.body;

  try {
    // 🔍 Fetch logged-in user
    const loggedInUser = await User.findById(userId);
    if (!loggedInUser) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    // 🚫 CUSTOMER CANNOT CREATE USERS
    if (loggedInUser.role === "customer") {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to create users",
      });
    }

    // 🔐 ROLE PERMISSION MATRIX
    const rolePermissions = {
      admin: ["customer"],
      "super-admin": ["customer", "admin"],
    };

    // 🔒 Validate requested role
    if (!role || !rolePermissions[loggedInUser.role]?.includes(role)) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to assign this role",
      });
    }

    // 🔍 Check existing user
    const existingUser = await User.findOne({
      $or: [{ email }, { phone }],
    });

    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: `User with this ${
          existingUser.email === email ? "email" : "phone"
        } already registered.`,
      });
    }

    // 🔐 Encrypt password
    const encryptedPassword = await encryptPassword(password);

    // ✅ Create user
    const newUser = new User({
      name,
      email,
      phone,
      card_number,
      password: encryptedPassword,
      role, // ✅ SAFE (validated above)
      isActive: true,
      address,
    });

    const savedUser = await newUser.save();

    // =====================
    // ✉ SEND EMAIL
    // =====================
    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 587,
      secure: false,
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
      connectionTimeout: 10000,
    });

    const htmlTemplate = `
      <div style="background:#3B82F6;padding:20px;font-family:Arial;">
        <div style="max-width:520px;margin:auto;background:#fff;border-radius:12px;padding:24px;">
          <h2>Hi ${name},</h2>
          <p>Your Bestours account has been created.</p>

          <p><strong>Email:</strong> ${email}</p>
          <p><strong>Password:</strong> ${password}</p>

          <a href="https://bestours.in/"
            style="display:inline-block;margin-top:20px;background:#3b82f6;color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none;">
            Login Now
          </a>

          <p style="margin-top:20px;font-size:12px;">
            — Team Bestours
          </p>
        </div>
      </div>
    `;

    await transporter.sendMail({
      from: `"Welcome to Bestours" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: "Welcome to Bestours 🎉",
      html: htmlTemplate,
    });

    // 🟢 Response
    return res.status(201).json({
      success: true,
      message: "User created successfully",
      data: {
        id: savedUser._id,
        email: savedUser.email,
        role: savedUser.role,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Something went wrong",
    });
  }
};

export const login = async (req, res) => {
  const { email, password } = req.body;

  try {
    // Find user by email
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({
        status: "error",
        message: "Invalid credentials",
      });
    }

    // Check password

    const isValid = await checkPassword(password, user.password);
    if (!isValid) {
      return res.status(404).json({
        status: "error",
        message: "Invalid credentials",
      });
    }

    // Payload for JWT
    const payload = { userId: user._id };

    // Generate tokens (without expiry)
    const accessToken = Jwt.sign(payload, process.env.ACCESS_KEY);
    const refreshToken = Jwt.sign(payload, process.env.ACCESS_KEY);

    // Update user with tokens
    user.access_token = accessToken;
    user.refresh_token = refreshToken;
    await user.save();

    return res.status(200).json({
      status: 200,
      success: true,
      isActive: user.isActive,
      message: "Logged in successfully",
      data: {
        tokens: { accessToken, refreshToken },
        role: user.user,
      },
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      status: "error",
      message: error?.message || "Something went wrong",
    });
  }
};

// export const getAllUsers = async (req, res) => {
//   try {
//     const userId = req.user.userId;

//     // 1️⃣ Get logged-in user's role
//     const loggedInUser = await User.findById(userId).select("role");

//     if (!loggedInUser) {
//       return res.status(404).json({ error: "User not found" });
//     }

//     // 2️⃣ Get sum of all TAC in all packages (unchanged)
//     const tacResult = await Package.aggregate([
//       {
//         $group: {
//           _id: null,
//           totalTac: { $sum: "$tac" },
//         },
//       },
//     ]);

//     const totalTac = tacResult[0]?.totalTac || 0;

//     // 3️⃣ If super-admin → all users, else → only customers
//     const usersQuery =
//       loggedInUser.role === "super-admin" ? {} : { role: "customer" };

//     const users = await User.find(usersQuery).select(
//       "-password -access_token -refresh_token"
//     );

//     // 4️⃣ SAME response
//     res.status(200).json({
//       totalTac,
//       users,
//     });
//   } catch (err) {
//     console.error(err);
//     res.status(500).json({ error: "Server error" });
//   }
// };

// GET /api/users?page=1&limit=10&search=faheem
export const getAllUsers = async (req, res) => {
  try {
    const userId = req.user.userId;

    // pagination
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    // search
    const search = req.query.search?.trim();

    // 1️⃣ logged-in user role
    const loggedInUser = await User.findById(userId).select("role");

    if (!loggedInUser) {
      return res.status(404).json({ error: "User not found" });
    }

    // 2️⃣ total TAC
    const tacResult = await Package.aggregate([
      {
        $group: {
          _id: null,
          totalTac: { $sum: "$tac" },
        },
      },
    ]);

    const totalTac = tacResult[0]?.totalTac || 0;

    // 3️⃣ base role filter
    let usersQuery =
      loggedInUser.role === "super-admin" ? {} : { role: "customer" };

    // 4️⃣ search filter
    if (search) {
      usersQuery.$or = [
        { name: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
        { phone: { $regex: search, $options: "i" } }, // optional
      ];
    }

    // 5️⃣ total count
    const total = await User.countDocuments(usersQuery);

    // 6️⃣ paginated users
    const users = await User.find(usersQuery)
      .select("-password -access_token -refresh_token")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .sort({ createdAt: -1 });

    // 7️⃣ response
    res.status(200).json({
      data: users,
      totalItems: total,
      currentPage: page,
      limit,
      totalPages: Math.ceil(total / limit),
      totalTac,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
};

export const getUserProfile = async (req, res) => {
  const userId = req.user.userId;

  try {
    // Redis key for this user
    // const cacheKey = `user_profile_${userId}`;

    // 1️⃣ Check Cache
    // const cachedData = await redis.get(cacheKey);
    // if (cachedData) {
    //   console.log("📦 User profile served from Redis");
    //   return res.status(200).json({
    //     status: 200,
    //     success: true,
    //     data: JSON.parse(cachedData),
    //   });
    // }

    // 2️⃣ DB Fetch
    const projection = {
      _id: 1,
      name: 1,
      phone: 1,
      email: 1,
      role: 1,
      card_number: 1,
      address: 1,
    };

    const userData = await User.findById(userId, projection);

    if (!userData) {
      return res.status(404).json({ message: "User not found" });
    }

    // 3️⃣ Store in Cache for 10 minutes (600 seconds)
    // await redis.setEx(cacheKey, 600, JSON.stringify(userData));

    res.status(200).json({
      status: 200,
      success: true,
      data: userData,
    });
  } catch (error) {
    res.status(400).json({ message: error?.message || "User not found" });
  }
};
export const deleteUser = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const { id } = req.params;

    const user = await User.findById(id)
      .select("-password -access_token -refresh_token")
      .session(session);

    if (!user) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({ message: "User not found" });
    }

    // 🔥 Delete all related data
    await Offer.deleteMany({ userId: id }).session(session);
    await Package.deleteMany({ userId: id }).session(session);
    await Referral.deleteMany({ userId: id }).session(session);

    // 🔥 Delete user
    await User.findByIdAndDelete(id).session(session);

    await session.commitTransaction();
    session.endSession();

    res.status(200).json({
      success: true,
      message: "User and all related data deleted successfully",
      deletedUser: user,
    });
  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    console.error("Delete user error:", err);
    res.status(500).json({ error: "Server error" });
  }
};

export const updateUserProfile = async (req, res) => {
  try {
    const userId = req.user.userId;

    const { name, phone, email, id, role, card_number, address } = req.body;

    // validation (optional)
    if (!name && !phone && !email && !role) {
      return res.status(400).json({
        status: 400,
        success: false,
        message: "Nothing to update",
      });
    }

    const updatedUser = await User.findByIdAndUpdate(
      id,
      { $set: { name, phone, email, role, card_number, address } },
      {
        new: true,
        select: "_id name phone email role",
      }
    );
    // await redis.del("users_list");
    // await redis.del(`user_profile_${userId}`);
    if (!updatedUser) {
      return res.status(404).json({ message: "User not found" });
    }

    res.status(200).json({
      status: 200,
      success: true,
      message: "Profile updated successfully",
      data: updatedUser,
    });
  } catch (error) {
    res.status(500).json({
      status: 500,
      success: false,
      message: error?.message || "Something went wrong",
    });
  }
};

export const migrateOfferuserId = async (req, res) => {
  try {
    const result = await Offer.updateMany(
      { userId: { $exists: true } }, // only old documents
      [
        {
          $set: { userId: "$userId" }, // copy value
        },
        {
          $unset: "userId", // remove old field
        },
      ]
    );

    return res.status(200).json({
      success: true,
      message: "Migration completed",
      result,
    });
  } catch (err) {
    console.error("Migration error:", err);
    return res
      .status(500)
      .json({ success: false, message: "Migration failed" });
  }
};
// add percentage and amount wallet section - add  sum of total rtevanue by indiisdual customer

export const updateUserOffer = async (req, res) => {
  try {
    // const userId = req.user.userId; // from auth middleware
    const { userId, offerPercentage, addAmountToWallet } = req.body;

    const updated = await Offer.findOneAndUpdate(
      { userId: userId }, // FIND by user
      {
        userId: userId,
        offerPercentage,
        addAmountToWallet,
      },
      {
        new: true,
        upsert: true, // create if not exist
      }
    );

    res.status(200).json({
      success: true,
      message: "User offer updated",
      data: updated,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: "Server error" });
  }
};

export const getUserOffer = async (req, res) => {
  try {
    const userId = req.params.userId;

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid or missing User ID",
      });
    }

    const objectUserId = new mongoose.Types.ObjectId(userId);

    const result = await Offer.aggregate([
      { $match: { userId: objectUserId } },

      // Join user data
      {
        $lookup: {
          from: "users",
          localField: "userId",
          foreignField: "_id",
          as: "user",
        },
      },
      { $unwind: { path: "$user", preserveNullAndEmptyArrays: true } },

      // Join packages
      {
        $lookup: {
          from: "packages",
          localField: "userId",
          foreignField: "userId",
          as: "packages",
        },
      },

      // Join referrals
      {
        $lookup: {
          from: "referrals",
          localField: "userId",
          foreignField: "userId", // 🔴 change if your field name differs
          as: "referrals",
        },
      },

      // Add counts & totals
      {
        $addFields: {
          packageCount: { $size: "$packages" },
          referralCount: { $size: "$referrals" },
          totalRevenue: {
            $sum: {
              $map: {
                input: "$packages",
                in: { $toDouble: "$$this.tac" },
              },
            },
          },
        },
      },

      // Final response shape
      {
        $project: {
          _id: 0,
          user: {
            name: "$user.name",
            card_number: "$user.card_number",
          },
          offer: {
            userId: "$userId",
            offerPercentage: { $ifNull: ["$offerPercentage", 0] },
            addAmountToWallet: { $ifNull: ["$addAmountToWallet", 0] },
          },
          packageCount: 1,
          referralCount: 1,
          totalRevenue: 1,
        },
      },
    ]);

    if (result.length === 0) {
      const user = await User.findById(userId).select("name card_number");

      return res.status(200).json({
        success: true,
        data: {
          user: user
            ? {
                name: user.name,
                card_number: user.card_number,
              }
            : {},
          offer: {
            userId,
            offerPercentage: 0,
            addAmountToWallet: 0,
          },
          packageCount: 0,
          referralCount: 0,
          totalRevenue: 0,
        },
      });
    }

    return res.status(200).json({
      success: true,
      data: result[0],
    });
  } catch (error) {
    console.error("getUserOffer error:", error);
    return res.status(500).json({
      success: false,
      message: "Server Error",
    });
  }
};

// export const getUserOffer = async (req, res) => {
//   try {
//     const userId = req.params.userId;

//     if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
//       return res.status(400).json({
//         success: false,
//         message: "Invalid or missing User ID",
//       });
//     }

//     const result = await Offer.aggregate([
//       { $match: { userId: new mongoose.Types.ObjectId(userId) } },

//       // Join user data
//       {
//         $lookup: {
//           from: "users",
//           localField: "userId",
//           foreignField: "_id",
//           as: "user",
//         },
//       },
//       { $unwind: { path: "$user", preserveNullAndEmptyArrays: true } },

//       // Join Package data and count
//       {
//         $lookup: {
//           from: "packages",
//           localField: "userId",
//           foreignField: "userId",
//           as: "packages",
//         },
//       },

//       // Add packageCount + totalRevenue field
//       {
//         $addFields: {
//           packageCount: { $size: "$packages" },
//           totalRevenue: {
//             $sum: {
//               $map: {
//                 input: "$packages",
//                 in: { $toDouble: "$$this.tac" }, // convert if stored as string
//               },
//             },
//           },
//         },
//       },

//       // Select only required fields
//       {
//         $project: {
//           _id: 0,
//           user: {
//             name: "$user.name",
//             card_number: "$user.card_number",
//           },
//           offer: {
//             userId: "$userId",
//             offerPercentage: { $ifNull: ["$offerPercentage", 0] },
//             addAmountToWallet: { $ifNull: ["$addAmountToWallet", 0] },
//           },
//           packageCount: 1,
//           totalRevenue: 1,
//         },
//       },
//     ]);

//     if (result.length === 0) {
//       return res.status(200).json({
//         success: true,
//         data: {
//           user: {},
//           offer: {
//             userId: userId,
//             offerPercentage: 0,
//             addAmountToWallet: 0,
//           },
//           packageCount: 0,
//           totalRevenue: 0,
//         },
//       });
//     }

//     return res.status(200).json({
//       success: true,
//       data: result[0],
//     });
//   } catch (error) {
//     console.error("getUserOffer error:", error);
//     return res.status(500).json({
//       success: false,
//       message: "Server Error",
//     });
//   }
// };

// export const getUserOffer = async (req, res) => {
//   try {
//     const userId = req.params.userId; // From URL params

//     // Validate
//     if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
//       return res.status(400).json({
//         success: false,
//         message: "Invalid or missing User ID",
//       });
//     }

//     // Fetch user offer
//     let offer = await Offer.findOne({ userId: userId });

//     // If not found → send default structure
//     if (!offer) {
//       offer = {
//         userId: userId,
//         offerPercentage: 0,
//         addAmountToWallet: 0,
//       };
//     }

//     return res.status(200).json({
//       success: true,
//       data: offer,
//     });
//   } catch (error) {
//     console.error("getUserOffer error:", error);
//     return res.status(500).json({
//       success: false,
//       message: "Server Error",
//     });
//   }
// };

export const createPackage = async (req, res) => {
  try {
    const {
      userId,
      guestId, // 👈 just a string
      salesPerson,
      destination,
      typeOfGroup,
      numberOfRooms,
      duration,
      transpotation,
      meals,
      hotels,
      numberOfMembers,
      packageAmount,
      advanceAmount,
      tac,
      balanceCutoffDate,
      travelStartDate,
      travelEndDate,
      specialNote,
      leadDate,
    } = req.body;

    // 🔹 Required field validation
    if (
      !userId ||
      !guestId ||
      !destination ||
      !numberOfRooms ||
      !duration ||
      !numberOfMembers ||
      !packageAmount ||
      !travelStartDate ||
      !travelEndDate
    ) {
      return res.status(400).json({
        success: false,
        message: "Please ensure all required fields are filled in",
      });
    }

    const pkgAmount = Number(packageAmount);
    const advAmount = Number(advanceAmount) || 0;

    const newPackage = await Package.create({
      userId,
      guestId, // 👈 stored as-is
      salesPerson,
      destination,
      typeOfGroup,
      numberOfRooms: Number(numberOfRooms),
      duration,
      transpotation,
      meals,
      hotels,
      numberOfMembers: numberOfMembers,
      packageAmount: pkgAmount,
      advanceAmount: advAmount,
      balanceAmount: pkgAmount - advAmount,
      tac: Number(tac) || 0,
      balanceCutoffDate,
      travelStartDate,
      travelEndDate,
      specialNote,
      leadDate,
    });

    res.status(201).json({
      success: true,
      message: "Package created successfully",
      data: newPackage,
    });
  } catch (error) {
    console.error("Error creating package:", error);

    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};
export const getUserPackage = async (req, res) => {
  try {
    const { userId } = req.params;

    // Validate User ID
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid or missing userId",
      });
    }

    // Fetch packages for the user
    const result = await Package.find({ userId: userId });

    return res.status(200).json({
      success: true,
      data: result || [],
    });
  } catch (error) {
    console.error("getUserPackage error:", error);
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// UPDATE Package
export const updatePackage = async (req, res) => {
  try {
    const updated = await Package.findOneAndUpdate(
      { _id: req?.body?.id, userId: req.body?.userId }, // ensure user owns it
      req.body,
      { new: true }
    );

    if (!updated) return res.status(404).json({ message: "Package not found" });

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const deletePackage = async (req, res) => {
  try {
    const { id } = req.params;

    // Validate ID
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid or missing package ID",
      });
    }

    const deleted = await Package.findByIdAndDelete(id);

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Package not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Package deleted successfully",
    });
  } catch (err) {
    console.error("deletePackage error:", err);
    return res.status(500).json({
      success: false,
      message: "Server Error",
    });
  }
};

export const getUserPackagesAndOffer = async (req, res) => {
  try {
    const userId = new mongoose.Types.ObjectId(req.user.userId);

    // const result = await Offer.aggregate([
    //   {
    //     $match: { userId },
    //   },
    //   {
    //     $lookup: {
    //       from: "packages",
    //       let: { uid: "$userId" },
    //       pipeline: [
    //         { $match: { $expr: { $eq: ["$userId", "$$uid"] } } },
    //         { $sort: { createdAt: -1 } },
    //       ],
    //       as: "packages",
    //     },
    //   },
    //   {
    //     $addFields: {
    //       packageCount: { $size: "$packages" },
    //     },
    //   },
    //   {
    //     $project: {
    //       _id: 1,
    //       userId: 1,
    //       offerPercentage: 1,
    //       addAmountToWallet: 1,
    //       packages: 1,
    //       packageCount: 1,
    //     },
    //   },
    // ]);

    // 🟦 No offer exists → return default offer + packages + count
    // if (!result || result.length === 0) {
    //   const packages = await Package.find({ userId }).sort({ createdAt: -1 });

    //   return res.status(200).json({
    //     userId,
    //     offerPercentage: 0,
    //     addAmountToWallet: 0,
    //     packages: packages,
    //     packageCount: packages.length,
    //   });
    // }

    const result = await Offer.aggregate([
      {
        $match: { userId },
      },
      {
        $lookup: {
          from: "packages",
          let: { uid: "$userId" },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ["$userId", "$$uid"] },
              },
            },
            { $sort: { createdAt: -1 } },

            // ❌ exclude fields here
            {
              $project: {
                salesPerson: 0,
                tac: 0,
                __v: 0,
              },
            },
          ],
          as: "packages",
        },
      },
      {
        $addFields: {
          packageCount: { $size: "$packages" },
        },
      },
      {
        $project: {
          _id: 1,
          userId: 1,
          offerPercentage: 1,
          addAmountToWallet: 1,
          packages: 1,
          packageCount: 1,
        },
      },
    ]);

    if (!result || result.length === 0) {
      const packages = await Package.find(
        { userId },
        { salesPerson: 0, tac: 0 } // ❌ excluded fields
      ).sort({ createdAt: -1 });

      return res.status(200).json({
        userId,
        offerPercentage: 0,
        addAmountToWallet: 0,
        packages,
        packageCount: packages.length,
      });
    }

    // 🟧 Offer exists
    return res.status(200).json(result[0]);
  } catch (error) {
    console.error("Error fetching user data:", error);
    res.status(500).json({ error: "Server error" });
  }
};

export const sendContactMail = async (req, res) => {
  try {
    const { name, email, phone, message } = req.body;

    if (!name || !email || !phone || !message) {
      return res
        .status(400)
        .json({ success: false, msg: "All fields required" });
    }

    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 587,
      secure: false,
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
      connectionTimeout: 10000,
    });

    const mailOptions = {
      from: `New Contact Form Submission "${name}" <${email}>`,
      to: `${process.env.EMAIL_USER}`,
      subject: "New Contact Form Submission",
      html: `
  <div style="background: #3B82F6; padding: 20px; font-family: 'Segoe UI', Arial, sans-serif; color-scheme: light;">

    <!-- Disable dark mode auto inversion -->
    <meta name="color-scheme" content="light" />
    <meta name="supported-color-schemes" content="light" />

    <div style="max-width: 520px; margin: auto; background: #ffffff; color: #000000; border-radius: 14px; padding: 28px; box-shadow: 0 6px 20px rgba(0,0,0,0.12);">

      <!-- Logo -->
      <div style="text-align: center; margin-bottom: 25px;">
        <img 
          src="https://img1.wsimg.com/isteam/ip/bea11793-9b5c-4765-b880-30d219d9b9ea/main%20logo-c7c120f.png/:/rs=w:640,h:194,cg=true,m/cr=w:640,h:194/qt=q:95"
          alt="Bestours Planners Logo"
          style="max-width: 180px; height: auto;"
        />
      </div>

      <h2 style="color: #000000; font-size: 18px; margin-bottom: 16px;">
        📩 New Customer Inquiry
      </h2>

      <p style="font-size: 14px; line-height: 1.5; color:#000000;">
        You have received a new customer message from your website contact form.
      </p>

      <!-- Details Box -->
      <div style="background: #f3f4f6; padding: 16px; border-radius: 10px; margin-top: 15px; font-size: 14px; line-height: 1.6; color:#000000;">

        <p style="margin: 0 0 10px 0;">
          <strong>Name:</strong><br/> ${name}
        </p>

        <p style="margin: 0 0 10px 0;">
          <strong>Email:</strong><br/> ${email}
        </p>

        <p style="margin: 0 0 10px 0;">
          <strong>Phone:</strong><br/> ${phone}
        </p>

        <p style="margin: 0;">
          <strong>Message:</strong><br/>
          <span style="display: inline-block; margin-top: 6px; background: #e5e7eb; padding: 10px; border-radius: 8px; line-height: 1.6; color:#000000;">
            ${message}
          </span>
        </p>

      </div>

      <!-- Contact Section -->
      <div style="margin-top: 25px; text-align: center; font-size: 13px; line-height: 1.5; color:#000000;">
        <p style="margin: 0;"><strong>Need Immediate Assistance?</strong></p>
        <p style="margin: 3px 0;">📞 +91 9778392081</p>
        <p style="margin: 3px 0;">📧 plan@bestours.in</p>
      </div>

      <p style="margin-top: 22px; font-size: 12px; text-align: center; color:#000000;">
        Best Regards,<br/>
        <strong>Team Bestours</strong>
      </p>

    </div>

    <p style="text-align: center; margin-top: 15px; font-size: 11px; color: #ffffff;">
      © ${new Date().getFullYear()} Team Bestours. All rights reserved.
    </p>
  </div>
`,
    };

    await transporter.sendMail(mailOptions);

    return res.json({ success: true, msg: "Message sent successfully" });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, msg: "Server error" });
  }
};

// SEND OTP
export const sendForgotOtp = async (req, res) => {
  try {
    const { email } = req.body;

    const user = await User.findOne({ email });
    if (!user)
      return res
        .status(404)
        .json({ success: false, message: "Email not found" });

    const otp = Math.floor(100000 + Math.random() * 900000).toString(); // 6-digit

    await Otp.deleteMany({ email });

    await Otp.create({
      email,
      otp,
      expiresAt: Date.now() + 2 * 60 * 60 * 1000,
    });

    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 587,
      secure: false,
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
      connectionTimeout: 10000,
    });

    await transporter.sendMail({
      from: `"Bestours Support" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: "Your Bestours OTP",
      html: `
  <!-- Prevent dark-mode color inversion -->
  <meta name="color-scheme" content="light" />
  <meta name="supported-color-schemes" content="light" />

  <div style="background:#f3f4f6; padding:45px 0; font-family:Arial, sans-serif; color-scheme: light;" bgcolor="#f3f4f6">

    <div style="
      max-width:500px;
      margin:0 auto;
      background:#ffffff;
      border-radius:22px;
      padding:45px 35px;
      box-shadow:0 10px 35px rgba(0,0,0,0.10);
      text-align:center;
      border:1px solid #eef0f3;
      color:#0f172a;
    " bgcolor="#ffffff">

      <!-- LOGO -->
      <div style="text-align:center; margin-bottom:25px;">
        <img 
          src="https://img1.wsimg.com/isteam/ip/bea11793-9b5c-4765-b880-30d219d9b9ea/main%20logo-c7c120f.png/:/rs=w:640,h:194,cg=true,m/cr=w:640,h:194/qt=q:95"
          alt="Bestours Planners Logo"
          style="max-width:180px; height:auto;"
        />
      </div>

      <!-- Gradient Header -->
      <div style="
        height:7px;
        width:100%;
        border-radius:6px;
        margin-bottom:28px;
        background:linear-gradient(to right, #3b82f6, #9333ea);
      "></div>

      <h2 style="margin:0; font-size:28px; color:#0f172a; font-weight:800;">
        Your OTP Code
      </h2>

      <p style="margin:16px 0 22px; font-size:15px; color:#475569; line-height:1.7;">
        Greetings from <strong style="color:#3b82f6;">Bestours</strong> ✈️  
        Use the One-Time Password below to continue.
      </p>

      <!-- OTP Box -->
      <div style="
        padding:3px;
        border-radius:20px;
        margin:38px 0;
        background:linear-gradient(to right, #3b82f6, #9333ea);
      ">
        <div style="
          background:#ffffff;
          padding:26px 0;
          border-radius:18px;
          color:#1e293b;
        " bgcolor="#ffffff">
          <span style="
            font-size:42px;
            letter-spacing:12px;
            color:#1e293b;
            font-weight:800;
            display:inline-block;
          ">
            ${otp}
          </span>
        </div>
      </div>

      <p style="font-size:13px; color:#94a3b8; margin-top:12px;">
        If you did not request this OTP, simply ignore this email.
      </p>
    </div>

    <!-- FOOTER -->
    <p style="text-align:center; margin-top:18px; font-size:12px; color:#6b7280;">
      Contact: <strong style="color:#3b82f6;">+91 9778392081</strong>
    </p>

    <p style="text-align:center; margin-top:6px; font-size:12px; color:#9ca3af;">
      © ${new Date().getFullYear()} Team Bestours 
    </p>
  </div>
`,
    });

    return res.json({ success: true, message: "OTP sent to email" });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const verifyForgotOtp = async (req, res) => {
  try {
    const { email, otp } = req.body;

    const otpDoc = await Otp.findOne({ email, otp });
    if (!otpDoc)
      return res.status(400).json({ success: false, message: "Invalid OTP" });

    if (otpDoc.expiresAt < Date.now()) {
      await Otp.deleteMany({ email });
      return res.status(400).json({ success: false, message: "OTP expired" });
    }

    return res.json({ success: true, message: "OTP verified" });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const resetPassword = async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;

    const otpDoc = await Otp.findOne({ email, otp });
    if (!otpDoc)
      return res.status(400).json({ success: false, message: "Invalid OTP" });

    if (otpDoc.expiresAt < Date.now())
      return res.status(400).json({ success: false, message: "OTP expired" });

    const encrypted = await encryptPassword(newPassword);

    const user = await User.findOne({ email });
    user.password = encrypted;
    await user.save();

    await Otp.deleteMany({ email });

    return res.json({ success: true, message: "Password reset successfully" });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const createReferral = async (req, res) => {
  try {
    const {
      userId,
      guestName,
      travelDate,
      package: packageName,
      numberOfMembers,
      contactNumber,
    } = req.body;

    // Validation
    if (
      !userId ||
      !guestName ||
      !travelDate ||
      !packageName ||
      !numberOfMembers ||
      !contactNumber
    ) {
      return res.status(400).json({
        success: false,
        message: "All required fields must be provided",
      });
    }

    const newReferral = await Referral.create({
      userId,
      guestName,
      travelDate,
      package: packageName,
      numberOfMembers: Number(numberOfMembers),
      contactNumber,
    });

    return res.status(201).json({
      success: true,
      message: "Referral created successfully",
      data: newReferral,
    });
  } catch (error) {
    console.error("Error creating referral:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

export const getUserReferral = async (req, res) => {
  try {
    const { userId } = req.params;

    // Validate User ID
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid or missing userId",
      });
    }

    // Fetch packages for the user
    const result = await Referral.find({ userId: userId });

    return res.status(200).json({
      success: true,
      data: result || [],
    });
  } catch (error) {
    console.error("getUserPackage error:", error);
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

export const updateReferral = async (req, res) => {
  try {
    const updated = await Referral.findOneAndUpdate(
      { _id: req?.body?.id, userId: req.body?.userId }, // ensure user owns it
      req.body,
      { new: true }
    );

    if (!updated) return res.status(404).json({ message: "Package not found" });

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const deleteReferral = async (req, res) => {
  try {
    const { id } = req.params;

    // Validate ID
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid or missing package ID",
      });
    }

    const deleted = await Referral.findByIdAndDelete(id);

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Package not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Package deleted successfully",
    });
  } catch (err) {
    console.error("deletePackage error:", err);
    return res.status(500).json({
      success: false,
      message: "Server Error",
    });
  }
};

export const getUserReferrals = async (req, res) => {
  try {
    const userId = req.user.userId;

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid or missing User ID",
      });
    }

    const referrals = await Referral.find({
      userId: userId, // 🔴 change if your field name is different
    }).sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: referrals.length,
      data: referrals,
    });
  } catch (error) {
    console.error("getUserReferrals error:", error);
    return res.status(500).json({
      success: false,
      message: "Server Error",
    });
  }
};

export const verifyToken = async (req, res) => {
  try {
    const { id_token } = req.body;

    if (!id_token) {
      return res.status(400).json({
        success: false,
        message: "id_token is required",
      });
    }

    const ticket = await client.verifyIdToken({
      idToken: id_token,
      audience: GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();

    const user = {
      googleId: payload.sub,
      email: payload.email,
      emailVerified: payload.email_verified,
      name: payload.name,
      picture: payload.picture,
    };

    // 👉 your business logic (offer / subscription / etc)
    return res.status(200).json({
      success: true,
      user,
    });
  } catch (error) {
    console.error("Google auth failed:", error);
    return res.status(401).json({
      success: false,
      message: "Invalid Google ID token",
    });
  }
};

export const generatePackageInvoice = async (req, res) => {
  try {
    const { packageId } = req.params;

    const pkg = await Package.findById(packageId);
    if (!pkg) return res.status(404).json({ message: "Package not found" });

    const user = await User.findById(pkg.userId);

    const doc = new PDFDocument({
      size: "A4",
      margin: 32,
      bufferPages: true,
    });
    doc.registerFont(
      "InterBold",
      path.join(__dirname, "../fonts/Inter_28pt-Bold.ttf")
    );

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `inline; filename=invoice-${pkg.guestId}.pdf`
    );

    doc.pipe(res);

    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;
    const margin = 32;
    const contentWidth = pageWidth - margin * 2;
    const footerY = pageHeight - 90;

    const colors = {
      primary: "#0F172A",
      secondary: "#1E40AF",
      accent: "#3B82F6",
      lightBlue: "#E8F0FE",
      border: "#E2E8F0",
      text: "#334155",
      textLight: "#64748B",
      success: "#10B981",
      warning: "#F59E0B",
      bgLight: "#F8FAFC",
      white: "#FFFFFF",
    };

    let y = margin;

    // ───────────────── TOP ACCENT LINE ─────────────────
    doc.fillColor(colors.accent).rect(margin, y, contentWidth, 4).fill();
    y += 18;

    // ───────────────── HEADER ─────────────────
    const logoPath = path.join(__dirname, "../logo.png");
    if (fs.existsSync(logoPath)) {
      doc.image(logoPath, pageWidth - 145, 0, {
        width: 145,
        align: "right",
      });
    }

    y += 52;

    // ───────────────── INVOICE TITLE ─────────────────
    doc
      .fillColor(colors.bgLight)
      .roundedRect(margin, y, contentWidth, 56, 8)
      .fill();

    doc
      .font("Helvetica-Bold")
      .fontSize(26)
      .fillColor(colors.primary)
      .text("INVOICE", margin + 16, y + 14);

    doc
      .fontSize(10)
      .font("Helvetica")
      .fillColor(colors.textLight)
      .text("Invoice No:", margin + 16, y + 42);

    doc
      .font("Helvetica-Bold")
      .fillColor(colors.secondary)
      .text(`#${pkg.guestId}`, 100, y + 42);

    const statusX = pageWidth - margin - 100;
    doc
      .fillColor(pkg.balanceAmount > 0 ? colors.warning : colors.success)
      .roundedRect(statusX, y + 18, 90, 26, 13)
      .fill();

    doc
      .font("Helvetica-Bold")
      .fontSize(11)
      .fillColor(colors.white)
      .text(pkg.balanceAmount > 0 ? "PENDING" : "PAID", statusX, y + 27.5, {
        width: 90,
        align: "center",
      });

    y += 74;

    // ───────────────── INFO CARDS ─────────────────
    const colGap = 18;
    const colWidth = (contentWidth - colGap) / 2;

    const infoCard = (x, title, items) => {
      const headerHeight = 26;
      const itemHeight = 28.5;
      const topPadding = 10;
      const bottomPadding = 12;

      // 🔥 AUTO HEIGHT
      const cardHeight =
        headerHeight + topPadding + items.length * itemHeight + bottomPadding;

      // Card container
      doc
        .fillColor(colors.white)
        .strokeColor(colors.border)
        .roundedRect(x, y, colWidth, cardHeight, 8)
        .fillAndStroke();

      // Header background
      doc
        .fillColor(colors.lightBlue)
        .roundedRect(x, y, colWidth, headerHeight, 8)
        .fill();

      // Header title
      doc
        .font("Helvetica-Bold")
        .fontSize(11)
        .fillColor(colors.secondary)
        .text(title, x + 14, y + 7);

      // Content
      let iy = y + headerHeight + topPadding;

      items.forEach((i) => {
        doc
          .font("Helvetica")
          .fontSize(8.5)
          .fillColor(colors.textLight)
          .text(i.label, x + 14, iy - 1.5);

        doc
          .font("Helvetica-Bold")
          .fontSize(10)
          .fillColor(colors.text)
          .text(i.value || "-", x + 14, iy + 12, {
            width: colWidth - 28,
          });

        iy += itemHeight;
      });

      // 🔁 return height so you can move y correctly
      return cardHeight;
    };

    const h1 = infoCard(margin, "BILL TO", [
      { label: "Guest Name", value: user?.guestName || user?.name },
      { label: "Email", value: user?.email },
      { label: "Guest ID", value: pkg.guestId },
      { label: "Phone", value: user?.phone },
    ]);

    const h2 = infoCard(margin + colWidth + colGap, "BOOKING DETAILS", [
      { label: "Booking Date", value: pkg.createdAt?.toDateString() },
      { label: "Arrival", value: pkg.travelStartDate?.toDateString() },
      { label: "Departure", value: pkg.travelEndDate?.toDateString() },
      {
        label: "Balance Cutoff date",
        value: pkg.balanceCutoffDate?.toDateString() || "-",
      },
    ]);

    y += Math.max(h1, h2) + 30; // Increased spacing to prevent overlap

    // ───────────────── ADDRESS ─────────────────
    const addressText = user?.address || "-";

    // calculate dynamic height
    const addressTextHeight = doc.heightOfString(addressText, {
      width: contentWidth - 28,
      fontSize: 10,
    });

    const minHeight = 46;
    const boxHeight = Math.max(minHeight, addressTextHeight + 38);

    // draw container
    doc
      .fillColor(colors.white)
      .strokeColor(colors.border)
      .roundedRect(margin, y, contentWidth, boxHeight, 8)
      .fillAndStroke();

    // label
    doc
      .fontSize(9)
      .fillColor(colors.textLight)
      .text("Address", margin + 14, y + 10);

    // address text
    doc
      .fontSize(10)
      .fillColor(colors.text)
      .text(addressText, margin + 14, y + 26, {
        width: contentWidth - 28,
      });

    // move Y for next section
    y += boxHeight + 22;

    // ───────────────── PACKAGE DETAILS ─────────────────
    doc
      .font("Helvetica-Bold")
      .fontSize(14)
      .fillColor(colors.primary)
      .text("Package Details", margin, y);

    y += 25;

    const rows = [
      ["Destination", pkg.destination],
      ["Group Type", pkg.typeOfGroup],
      ["Pax", pkg.numberOfMembers || "-"],
      ["Hotel", pkg.hotels],
      ["Rooms", pkg.numberOfRooms],
      ["Transport", pkg.transpotation],
      ["Meals", pkg.meals],
      ["Salesperson", pkg.salesPerson?.toUpperCase() || "-"],
    ];

    rows.forEach(([l, v]) => {
      doc
        .fontSize(9)
        .fillColor(colors.textLight)
        .text(l, margin + 10, y);

      doc
        .fontSize(10)
        .font("Helvetica-Bold")
        .fillColor(colors.text)
        .text(v || "-", margin + contentWidth - 220, y, {
          width: 210,
        });

      y += 20;
    });

    y += 12;

    // ───────────────── PAYMENT SUMMARY ─────────────────
    doc
      .font("Helvetica-Bold")
      .fontSize(14)
      .fillColor(colors.primary)
      .text("Payment Summary", margin, y);

    y += 30;

    const cards = [
      ["Total", pkg.packageAmount, colors.primary],
      ["Paid", pkg.advanceAmount, colors.success],
      [
        "Balance",
        pkg.balanceAmount,
        pkg.balanceAmount > 0 ? colors.warning : colors.success,
      ],
    ];

    const cardWidth = (contentWidth - 24) / 3;

    cards.forEach((c, i) => {
      const x = margin + i * (cardWidth + 12);

      doc
        .strokeColor(c[2])
        .lineWidth(1.6)
        .roundedRect(x, y, cardWidth, 56, 10)
        .stroke();

      doc
        .fontSize(9)
        .fillColor(colors.textLight)
        .text(c[0], x + 14, y + 12);

      doc
        .font("InterBold")
        .fontSize(15)
        .fillColor(c[2])
        .text(`₹ ${(c[1] || 0).toLocaleString()} /-`, x + 14, y + 30);
    });

    // ───────────────── FOOTER ─────────────────
    doc
      .strokeColor(colors.border)
      .moveTo(margin, footerY - 20)
      .lineTo(pageWidth - margin, footerY - 20)
      .stroke();

    doc
      .font("Helvetica-Bold")
      .fontSize(13)
      .fillColor(colors.secondary)
      .text("Thank you for choosing Bestours!", margin, footerY + 10);

    doc
      .fontSize(9)
      .font("Helvetica")
      .fillColor(colors.text)
      .text(
        "Bestours, S7, 2nd Floor, Ajiyal Complex, Thrikkakara, Kakkanad, Kochi, Kerala 682030\nPh: 9207392081 | 9778392081 | plan@bestours.in | bestours.in",
        margin,
        footerY + 32
      );

    // Seal
    const sealPath = path.join(__dirname, "../seal.png");
    if (fs.existsSync(sealPath)) {
      doc.image(sealPath, pageWidth - margin - 80, footerY - 15, {
        width: 90,
      });
    }

    doc.end();
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Invoice generation failed" });
  }
};

// Helper function: Add text-based logo (centered)
function addTextLogo(doc, pageWidth) {
  const logoY = 50;

  doc
    .fontSize(28)
    .fillColor("#1e40af")
    .font("Helvetica-Bold")
    .text("Bestours", 0, logoY, {
      width: pageWidth,
      align: "center",
    });

  doc
    .fontSize(10)
    .fillColor("#666666")
    .font("Helvetica")
    .text("Travel With The Best", 0, logoY + 35, {
      width: pageWidth,
      align: "center",
    });

  doc.y = logoY + 70; // Set position after text logo
}

// Helper function: Draw circular seal placeholder
function drawSealPlaceholder(doc, centerX, centerY) {
  const radius = 40;

  // Save current state
  doc.save();

  // Outer circle
  doc
    .circle(centerX, centerY, radius)
    .lineWidth(3)
    .strokeColor("#4a7ab5")
    .stroke();

  // Inner circle
  doc
    .circle(centerX, centerY, radius - 5)
    .lineWidth(1)
    .strokeColor("#4a7ab5")
    .stroke();

  // Text
  doc
    .fontSize(10)
    .fillColor("#4a7ab5")
    .font("Helvetica-Bold")
    .text("Bestours", centerX - 25, centerY - 20, {
      width: 50,
      align: "center",
    });

  doc.fontSize(7).text("Travel With", centerX - 25, centerY - 5, {
    width: 50,
    align: "center",
  });

  doc.text("The Best", centerX - 25, centerY + 5, {
    width: 50,
    align: "center",
  });

  // Restore state
  doc.restore();
}

export const generatePackageInvoiceMail = async (packageId) => {
  try {
    // 🔹 Fetch package
    const pkg = await Package.findById(packageId);
    if (!pkg) {
      return res.status(404).json({ message: "Package not found" });
    }

    // 🔹 Fetch user (address comes from here)
    const user = await User.findById(pkg.userId);

    // 🔹 PDF setup

    const doc = new PDFDocument({
      size: "A4",
      margin: 32,
      bufferPages: true,
    });
    doc.registerFont(
      "InterBold",
      path.join(__dirname, "../fonts/Inter_28pt-Bold.ttf")
    );

    const buffers = [];
    doc.on("data", buffers.push.bind(buffers));

    const pdfPromise = new Promise((resolve, reject) => {
      doc.on("end", () => resolve(Buffer.concat(buffers)));
      doc.on("error", reject);
    });

    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;
    const margin = 32;
    const contentWidth = pageWidth - margin * 2;
    const footerY = pageHeight - 90;

    const colors = {
      primary: "#0F172A",
      secondary: "#1E40AF",
      accent: "#3B82F6",
      lightBlue: "#E8F0FE",
      border: "#E2E8F0",
      text: "#334155",
      textLight: "#64748B",
      success: "#10B981",
      warning: "#F59E0B",
      bgLight: "#F8FAFC",
      white: "#FFFFFF",
    };

    let y = margin;

    // ───────────────── TOP ACCENT LINE ─────────────────
    doc.fillColor(colors.accent).rect(margin, y, contentWidth, 4).fill();
    y += 18;

    // ───────────────── HEADER ─────────────────
    const logoPath = path.join(__dirname, "../logo.png");
    if (fs.existsSync(logoPath)) {
      doc.image(logoPath, pageWidth - 145, 0, {
        width: 145,
        align: "right",
      });
    }

    y += 52;

    // ───────────────── INVOICE TITLE ─────────────────
    doc
      .fillColor(colors.bgLight)
      .roundedRect(margin, y, contentWidth, 56, 8)
      .fill();

    doc
      .font("Helvetica-Bold")
      .fontSize(26)
      .fillColor(colors.primary)
      .text("INVOICE", margin + 16, y + 14);

    doc
      .fontSize(10)
      .font("Helvetica")
      .fillColor(colors.textLight)
      .text("Invoice No:", margin + 16, y + 42);

    doc
      .font("Helvetica-Bold")
      .fillColor(colors.secondary)
      .text(`#${pkg.guestId}`, 100, y + 42);

    const statusX = pageWidth - margin - 100;
    doc
      .fillColor(pkg.balanceAmount > 0 ? colors.warning : colors.success)
      .roundedRect(statusX, y + 18, 90, 26, 13)
      .fill();

    doc
      .font("Helvetica-Bold")
      .fontSize(11)
      .fillColor(colors.white)
      .text(pkg.balanceAmount > 0 ? "PENDING" : "PAID", statusX, y + 27.5, {
        width: 90,
        align: "center",
      });

    y += 74;

    // ───────────────── INFO CARDS ─────────────────
    const colGap = 18;
    const colWidth = (contentWidth - colGap) / 2;

    const infoCard = (x, title, items) => {
      const headerHeight = 26;
      const itemHeight = 28.5;
      const topPadding = 10;
      const bottomPadding = 12;

      // 🔥 AUTO HEIGHT
      const cardHeight =
        headerHeight + topPadding + items.length * itemHeight + bottomPadding;

      // Card container
      doc
        .fillColor(colors.white)
        .strokeColor(colors.border)
        .roundedRect(x, y, colWidth, cardHeight, 8)
        .fillAndStroke();

      // Header background
      doc
        .fillColor(colors.lightBlue)
        .roundedRect(x, y, colWidth, headerHeight, 8)
        .fill();

      // Header title
      doc
        .font("Helvetica-Bold")
        .fontSize(11)
        .fillColor(colors.secondary)
        .text(title, x + 14, y + 7);

      // Content
      let iy = y + headerHeight + topPadding;

      items.forEach((i) => {
        doc
          .font("Helvetica")
          .fontSize(8.5)
          .fillColor(colors.textLight)
          .text(i.label, x + 14, iy - 1.5);

        doc
          .font("Helvetica-Bold")
          .fontSize(10)
          .fillColor(colors.text)
          .text(i.value || "-", x + 14, iy + 12, {
            width: colWidth - 28,
          });

        iy += itemHeight;
      });

      // 🔁 return height so you can move y correctly
      return cardHeight;
    };

    const h1 = infoCard(margin, "BILL TO", [
      { label: "Guest Name", value: user?.guestName || user?.name },
      { label: "Email", value: user?.email },
      { label: "Guest ID", value: pkg.guestId },
      { label: "Phone", value: user?.phone },
    ]);

    const h2 = infoCard(margin + colWidth + colGap, "BOOKING DETAILS", [
      { label: "Booking Date", value: pkg.createdAt?.toDateString() },
      { label: "Arrival", value: pkg.travelStartDate?.toDateString() },
      { label: "Departure", value: pkg.travelEndDate?.toDateString() },
      {
        label: "Balance Cutoff date",
        value: pkg.balanceCutoffDate?.toDateString() || "-",
      },
    ]);

    y += Math.max(h1, h2) + 30; // Increased spacing to prevent overlap

    // ───────────────── ADDRESS ─────────────────
    const addressText = user?.address || "-";

    // calculate dynamic height
    const addressTextHeight = doc.heightOfString(addressText, {
      width: contentWidth - 28,
      fontSize: 10,
    });

    const minHeight = 46;
    const boxHeight = Math.max(minHeight, addressTextHeight + 38);

    // draw container
    doc
      .fillColor(colors.white)
      .strokeColor(colors.border)
      .roundedRect(margin, y, contentWidth, boxHeight, 8)
      .fillAndStroke();

    // label
    doc
      .fontSize(9)
      .fillColor(colors.textLight)
      .text("Address", margin + 14, y + 10);

    // address text
    doc
      .fontSize(10)
      .fillColor(colors.text)
      .text(addressText, margin + 14, y + 26, {
        width: contentWidth - 28,
      });

    // move Y for next section
    y += boxHeight + 22;

    // ───────────────── PACKAGE DETAILS ─────────────────
    doc
      .font("Helvetica-Bold")
      .fontSize(14)
      .fillColor(colors.primary)
      .text("Package Details", margin, y);

    y += 25;

    const rows = [
      ["Destination", pkg.destination],
      ["Group Type", pkg.typeOfGroup],
      ["Pax", pkg.numberOfMembers || "-"],
      ["Hotel", pkg.hotels],
      ["Rooms", pkg.numberOfRooms],
      ["Transport", pkg.transpotation],
      ["Meals", pkg.meals],
      ["Salesperson", pkg.salesPerson?.toUpperCase() || "-"],
    ];

    rows.forEach(([l, v]) => {
      doc
        .fontSize(9)
        .fillColor(colors.textLight)
        .text(l, margin + 10, y);

      doc
        .fontSize(10)
        .font("Helvetica-Bold")
        .fillColor(colors.text)
        .text(v || "-", margin + contentWidth - 220, y, {
          width: 210,
        });

      y += 20;
    });

    y += 12;

    // ───────────────── PAYMENT SUMMARY ─────────────────
    doc
      .font("Helvetica-Bold")
      .fontSize(14)
      .fillColor(colors.primary)
      .text("Payment Summary", margin, y);

    y += 30;

    const cards = [
      ["Total", pkg.packageAmount, colors.primary],
      ["Paid", pkg.advanceAmount, colors.success],
      [
        "Balance",
        pkg.balanceAmount,
        pkg.balanceAmount > 0 ? colors.warning : colors.success,
      ],
    ];

    const cardWidth = (contentWidth - 24) / 3;

    cards.forEach((c, i) => {
      const x = margin + i * (cardWidth + 12);

      doc
        .strokeColor(c[2])
        .lineWidth(1.6)
        .roundedRect(x, y, cardWidth, 56, 10)
        .stroke();

      doc
        .fontSize(9)
        .fillColor(colors.textLight)
        .text(c[0], x + 14, y + 12);

      doc
        .font("InterBold")
        .fontSize(15)
        .fillColor(c[2])
        .text(`₹ ${(c[1] || 0).toLocaleString()} /-`, x + 14, y + 30);
    });

    // ───────────────── FOOTER ─────────────────
    doc
      .strokeColor(colors.border)
      .moveTo(margin, footerY - 20)
      .lineTo(pageWidth - margin, footerY - 20)
      .stroke();

    doc
      .font("Helvetica-Bold")
      .fontSize(13)
      .fillColor(colors.secondary)
      .text("Thank you for choosing Bestours!", margin, footerY + 10);

    doc
      .fontSize(9)
      .font("InterBold")
      .fillColor(colors.text)
      .text(
        "Bestours, S7, 2nd Floor, Ajiyal Complex, Thrikkakara, Kakkanad, Kochi, Kerala 682030\nPh: 9207392081 | 9778392081 | plan@bestours.in | bestours.in",
        margin,
        footerY + 32
      );

    // Seal
    const sealPath = path.join(__dirname, "../seal.png");
    if (fs.existsSync(sealPath)) {
      doc.image(sealPath, pageWidth - margin - 80, footerY - 15, {
        width: 90,
      });
    }

    doc.end();
    return await pdfPromise;
  } catch (err) {
    console.error("Invoice generation error:", err);
    throw err;
  }
};

export const sendInvoiceMail = async (req, res) => {
  try {
    const { packageId } = req.body;

    if (!packageId) {
      return res.status(400).json({ message: "packageId is required" });
    }

    // 1️⃣ Fetch package
    const pkg = await Package.findById(packageId);
    if (!pkg) {
      return res.status(404).json({ message: "Package not found" });
    }

    // 2️⃣ Fetch user from package.userId
    const user = await User.findById(pkg.userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    // // 🔹 Fetch invoice PDF from existing endpoint
    // const pdfResponse = await axios.get(
    //   `${process.env.BASE_URL}/invoice/${packageId}`,
    //   { responseType: "arraybuffer" }
    // );

    // const pdfBuffer = Buffer.from(pdfResponse.data);

    const pdfBuffer = await generatePackageInvoiceMail(packageId);

    // 🔹 Mail transporter (same as OTP)
    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 587,
      secure: false,
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
      connectionTimeout: 10000,
    });

    await transporter.sendMail({
      from: `"Bestours Support" <${process.env.EMAIL_USER}>`,
      to: user?.email,
      subject: `Your Bestours Invoice – ${pkg?.guestId}`,
      html: `<!-- Force light mode -->
<meta name="color-scheme" content="light" />
<meta name="supported-color-schemes" content="light" />

<div style="background:#f4f6f8;padding:40px 0;font-family:Arial,Helvetica,sans-serif;" bgcolor="#f4f6f8">

  <div style="
    max-width:560px;
    margin:0 auto;
    background:#ffffff;
    border-radius:14px;
    padding:36px 34px;
    border:1px solid #e5e7eb;
    color:#111827;
  " bgcolor="#ffffff">

    <!-- LOGO -->
    <div style="text-align:center;margin-bottom:24px;">
      <img
        src="https://img1.wsimg.com/isteam/ip/bea11793-9b5c-4765-b880-30d219d9b9ea/main%20logo-c7c120f.png/:/rs=w:640,h:194,cg=true,m/cr=w:640,h:194/qt=q:95"
        alt="Bestours"
        style="max-width:170px;height:auto;"
      />
    </div>

    <!-- TITLE -->
    <h2 style="margin:0 0 8px;font-size:24px;font-weight:700;color:#0f172a;text-align:center;">
      Package Confirmation
    </h2>

    <p style="margin:0 0 26px;font-size:14px;color:#475569;text-align:center;">
      Thank you for choosing <strong>Bestours</strong>
    </p>

    <!-- CONTENT -->
    <p style="font-size:15px;color:#1f2937;line-height:1.7;margin:0 0 14px;">
      Hello <strong>${user?.name || "Guest"}</strong>,
    </p>

    <p style="font-size:15px;color:#374151;line-height:1.7;margin:0 0 22px;">
      Please find attached your travel invoice for the booking made with Bestours.
      This document contains the complete payment and trip details for your reference.
    </p>

    <!-- INVOICE INFO -->
    <div style="
      background:#f8fafc;
      border:1px solid #e5e7eb;
      border-radius:10px;
      padding:16px 18px;
      margin-bottom:26px;
      font-size:14px;
      color:#111827;
    ">
      <strong>Invoice ID:</strong> ${pkg?.guestId}<br/>
      <strong>Document:</strong> Travel Invoice (PDF)
    </div>

    <p style="font-size:14px;color:#4b5563;line-height:1.7;margin-bottom:26px;">
      If you have any questions regarding this invoice or your travel arrangements,
      please contact our support team. We’ll be happy to assist you.
    </p>

    <!-- SIGN OFF -->
    <p style="font-size:14px;color:#1f2937;margin-bottom:6px;">
      Kind regards,
    </p>

    <p style="font-size:14px;color:#111827;font-weight:600;margin:0;">
      Team Bestours
    </p>
  </div>

  <!-- FOOTER -->
  <p style="text-align:center;margin:18px 0 6px;font-size:12px;color:#6b7280;">
    Support: <strong style="color:#2563eb;">+91 9778392081</strong>
  </p>

  <p style="text-align:center;margin:0;font-size:12px;color:#9ca3af;">
    © ${new Date().getFullYear()} Bestours. All rights reserved.
  </p>

</div>

      `,
      attachments: [
        {
          filename: `invoice-${pkg?.guestId}.pdf`,
          content: pdfBuffer,
        },
      ],
    });

    res.json({ message: "Invoice email sent successfully" });
  } catch (err) {
    console.error("Invoice mail error:", err);
    res.status(500).json({ message: "Failed to send invoice email" });
  }
};

export const getUpcomingPackages = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const today = new Date();
    const search = req.query.search?.trim();

    const pipeline = [
      // 1️⃣ upcoming packages
      {
        $match: {
          travelStartDate: { $gte: today },
        },
      },

      // 2️⃣ join users
      {
        $lookup: {
          from: "users",
          localField: "userId",
          foreignField: "_id",
          as: "user",
        },
      },

      // 3️⃣ array → object
      {
        $unwind: {
          path: "$user",
          preserveNullAndEmptyArrays: true,
        },
      },

      // 4️⃣ search
      ...(search
        ? [
            {
              $match: {
                $or: [
                  { destination: { $regex: search, $options: "i" } },
                  { salesPerson: { $regex: search, $options: "i" } },
                  { "user.name": { $regex: search, $options: "i" } },
                ],
              },
            },
          ]
        : []),

      // 5️⃣ sort nearest date
      { $sort: { travelStartDate: 1 } },

      // 6️⃣ project fields (UPDATED)
      {
        $project: {
          packageId: "$_id",
          userId: "$user._id", // ✅ returned from users table
          customerName: { $ifNull: ["$user.name", "Guest"] },
          travelStartDate: 1,
          destination: 1,
          salesPerson: 1,
        },
      },

      // 7️⃣ pagination
      { $skip: skip },
      { $limit: limit },
    ];

    const data = await Package.aggregate(pipeline);

    // count (with search)
    const countPipeline = [
      { $match: { travelStartDate: { $gte: today } } },
      {
        $lookup: {
          from: "users",
          localField: "userId",
          foreignField: "_id",
          as: "user",
        },
      },
      { $unwind: { path: "$user", preserveNullAndEmptyArrays: true } },
      ...(search
        ? [
            {
              $match: {
                $or: [
                  { destination: { $regex: search, $options: "i" } },
                  { salesPerson: { $regex: search, $options: "i" } },
                  { "user.name": { $regex: search, $options: "i" } },
                ],
              },
            },
          ]
        : []),
      { $count: "total" },
    ];

    const countResult = await Package.aggregate(countPipeline);
    const totalItems = countResult[0]?.total || 0;

    res.status(200).json({
      data,
      totalItems,
      currentPage: page,
      limit,
      totalPages: Math.ceil(totalItems / limit),
    });
  } catch (error) {
    console.error("Upcoming Packages Error:", error);
    res.status(500).json({ message: "Server Error" });
  }
};
// export const getPackagesByMonthReport = async (req, res) => {
//   try {
//     const { year, month, page = 1, limit = 10 } = req.query;

//     if (!year || !month) {
//       return res.status(400).json({
//         message: "Year and month are required",
//       });
//     }

//     const parsedYear = parseInt(year);
//     const parsedMonth = parseInt(month);
//     const parsedPage = parseInt(page);
//     const parsedLimit = parseInt(limit);

//     if (parsedMonth < 1 || parsedMonth > 12) {
//       return res.status(400).json({
//         message: "Month must be between 1 and 12",
//       });
//     }

//     const skip = (parsedPage - 1) * parsedLimit;

//     // 📅 Monthly Range
//     const monthStart = new Date(parsedYear, parsedMonth - 1, 1);
//     const monthEnd = new Date(parsedYear, parsedMonth, 1);

//     const monthlyMatch = {
//       travelStartDate: { $gte: monthStart, $lt: monthEnd },
//     };

//     const [data, totalItems] = await Promise.all([
//       Package.find(monthlyMatch)
//         .select(
//           "salesPerson destination packageAmount travelStartDate tac guestId userId"
//         )
//         .populate({
//           path: "userId",
//           select: "name",
//         })
//         .sort({ travelStartDate: -1 })
//         .skip(skip)
//         .limit(parsedLimit)
//         .lean(),

//       Package.countDocuments(monthlyMatch),
//     ]);

//     // ✅ Attach user.name as guestName
//     const formattedData = data.map((item) => ({
//       _id: item._id,
//       guestId: item.guestId,
//       guestName: item.userId?.name || null,
//       salesPerson: item.salesPerson,
//       destination: item.destination,
//       packageAmount: item.packageAmount,
//       travelStartDate: item.travelStartDate,
//       tac: item.tac,
//     }));

//     return res.status(200).json({
//       data: formattedData,
//       totalItems,
//       currentPage: parsedPage,
//       limit: parsedLimit,
//       totalPages: Math.ceil(totalItems / parsedLimit),
//     });
//   } catch (error) {
//     console.error("Monthly report error:", error);
//     return res.status(500).json({
//       message: "Server Error",
//       error: error.message,
//     });
//   }
// };

// export const getPackagesByMonthReport = async (req, res) => {
//   try {
//     const { year, month, type, page = 1, limit = 10 } = req.query;

//     if (!year || !month) {
//       return res.status(400).json({
//         message: "Year and month are required",
//       });
//     }

//     const parsedYear = parseInt(year);
//     const parsedMonth = parseInt(month);
//     const parsedPage = parseInt(page);
//     const parsedLimit = parseInt(limit);

//     if (parsedMonth < 1 || parsedMonth > 12) {
//       return res.status(400).json({
//         message: "Month must be between 1 and 12",
//       });
//     }

//     const skip = (parsedPage - 1) * parsedLimit;

//     // ✅ Decide which date field to use
//     // type=lead   => createdAt
//     // type=travel => travelStartDate
//     const dateField = type === "lead" ? "createdAt" : "travelStartDate";

//     // 📅 Monthly Range
//     const monthStart = new Date(parsedYear, parsedMonth - 1, 1);

//     const monthEnd = new Date(parsedYear, parsedMonth, 1);

//     // ✅ Dynamic filter
//     const monthlyMatch = {
//       [dateField]: {
//         $gte: monthStart,
//         $lt: monthEnd,
//       },
//     };

//     const [data, totalItems] = await Promise.all([
//       Package.find(monthlyMatch)
//         .select(
//           `
//           salesPerson
//           destination
//           packageAmount
//           travelStartDate
//           createdAt
//           tac
//           guestId
//           userId
//           leadDate
//         `
//         )
//         .populate({
//           path: "userId",
//           select: "name",
//         })
//         .sort({
//           [dateField]: -1,
//         })
//         .skip(skip)
//         .limit(parsedLimit)
//         .lean(),

//       Package.countDocuments(monthlyMatch),
//     ]);

//     // ✅ Format response
//     const formattedData = data.map((item) => ({
//       _id: item._id,
//       guestId: item.guestId,
//       guestName: item.userId?.name || null,
//       salesPerson: item.salesPerson,
//       destination: item.destination,
//       packageAmount: item.packageAmount,

//       // ✅ Travel Date
//       travelStartDate: item.travelStartDate,

//       // ✅ Lead Date
//       leadDate: item.leadDate || item.createdAt,

//       tac: item.tac,
//     }));

//     return res.status(200).json({
//       reportType: type || "travel",
//       dateFieldUsed: dateField,

//       data: formattedData,

//       totalItems,
//       currentPage: parsedPage,
//       limit: parsedLimit,
//       totalPages: Math.ceil(totalItems / parsedLimit),
//     });
//   } catch (error) {
//     console.error("Monthly report error:", error);

//     return res.status(500).json({
//       message: "Server Error",
//       error: error.message,
//     });
//   }
// };

// export const getPackagesSummaryReport = async (req, res) => {
//   try {
//     const { year, type } = req.query;

//     if (!year) {
//       return res.status(400).json({
//         message: "Year is required",
//       });
//     }

//     const parsedYear = parseInt(year);

//     // ✅ Decide which date field to use
//     // type=lead   => createdAt
//     // type=travel => travelStartDate
//     const dateField = type === "lead" ? "createdAt" : "travelStartDate";

//     // 📅 Year Range
//     const yearStart = new Date(parsedYear, 0, 1);
//     const yearEnd = new Date(parsedYear + 1, 0, 1);

//     // ✅ Dynamic filter
//     const yearlyMatch = {
//       [dateField]: {
//         $gte: yearStart,
//         $lt: yearEnd,
//       },
//     };

//     const [monthlyAgg, yearlyAgg, yearlyCustomers] = await Promise.all([
//       // ✅ Monthly (Jan–Dec)
//       Package.aggregate([
//         {
//           $match: yearlyMatch,
//         },
//         {
//           $group: {
//             _id: {
//               $month: `$${dateField}`,
//             },
//             totalTac: { $sum: "$tac" },
//             totalTrips: { $sum: 1 },
//             customers: { $addToSet: "$userId" },
//           },
//         },
//         {
//           $project: {
//             _id: 0,
//             month: "$_id",
//             totalTac: 1,
//             totalTrips: 1,
//             totalCustomers: {
//               $size: "$customers",
//             },
//           },
//         },
//         {
//           $sort: {
//             month: 1,
//           },
//         },
//       ]),

//       // ✅ Yearly totals
//       Package.aggregate([
//         {
//           $match: yearlyMatch,
//         },
//         {
//           $group: {
//             _id: null,
//             totalTacOfTheYear: {
//               $sum: "$tac",
//             },
//             totalTripsSumOfTheYear: {
//               $sum: 1,
//             },
//           },
//         },
//       ]),

//       // ✅ Yearly unique customers
//       Package.distinct("userId", yearlyMatch),
//     ]);

//     // ✅ Ensure all 12 months exist
//     const fullYearMonths = Array.from({ length: 12 }, (_, i) => {
//       const found = monthlyAgg.find((m) => m.month === i + 1);

//       return (
//         found || {
//           month: i + 1,
//           totalTac: 0,
//           totalTrips: 0,
//           totalCustomers: 0,
//         }
//       );
//     });

//     const yearly = {
//       totalTacOfTheYear:
//         yearlyAgg.length > 0 ? yearlyAgg[0].totalTacOfTheYear : 0,

//       totalTripsSumOfTheYear:
//         yearlyAgg.length > 0 ? yearlyAgg[0].totalTripsSumOfTheYear : 0,

//       totalCustomersOftheYear: yearlyCustomers.length,

//       // ✅ Added response field
//       reportType: type || "travel",
//       dateFieldUsed: dateField,
//     };

//     return res.status(200).json({
//       monthly: fullYearMonths,
//       yearly,
//     });
//   } catch (error) {
//     console.error("Summary report error:", error);

//     return res.status(500).json({
//       message: "Server Error",
//       error: error.message,
//     });
//   }
// };

export const getPackagesByMonthReport = async (req, res) => {
  try {
    const { year, month, type, page = 1, limit = 10 } = req.query;

    if (!year || !month) {
      return res.status(400).json({
        message: "Year and month are required",
      });
    }

    const parsedYear = parseInt(year);
    const parsedMonth = parseInt(month);
    const parsedPage = parseInt(page);
    const parsedLimit = parseInt(limit);

    if (parsedMonth < 1 || parsedMonth > 12) {
      return res.status(400).json({
        message: "Month must be between 1 and 12",
      });
    }

    const skip = (parsedPage - 1) * parsedLimit;

    // Monthly Range
    const monthStart = new Date(parsedYear, parsedMonth - 1, 1);
    const monthEnd = new Date(parsedYear, parsedMonth, 1);

    let monthlyMatch = {};
    let sortField = "travelStartDate";
    let dateFieldUsed = "travelStartDate";

    if (type === "lead") {
      sortField = "leadDate";
      dateFieldUsed = "leadDate (fallback: createdAt)";

      // Use leadDate if available, otherwise createdAt
      monthlyMatch = {
        $or: [
          {
            leadDate: {
              $ne: null,
              $gte: monthStart,
              $lt: monthEnd,
            },
          },
          {
            $and: [
              {
                $or: [{ leadDate: null }, { leadDate: { $exists: false } }],
              },
              {
                createdAt: {
                  $gte: monthStart,
                  $lt: monthEnd,
                },
              },
            ],
          },
        ],
      };
    } else {
      // Travel report
      monthlyMatch = {
        travelStartDate: {
          $gte: monthStart,
          $lt: monthEnd,
        },
      };
    }

    const [data, totalItems] = await Promise.all([
      Package.find(monthlyMatch)
        .select(
          `
          salesPerson
          destination
          packageAmount
          travelStartDate
          createdAt
          tac
          guestId
          userId
          leadDate
        `
        )
        .populate({
          path: "userId",
          select: "name",
        })
        // .sort({
        //   [sortField]: -1,
        // })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parsedLimit)
        .lean(),

      Package.countDocuments(monthlyMatch),
    ]);

    const formattedData = data.map((item) => ({
      _id: item._id,
      guestId: item.guestId,
      guestName: item.userId?.name || null,
      salesPerson: item.salesPerson,
      destination: item.destination,
      packageAmount: item.packageAmount,

      // Travel Date
      travelStartDate: item.travelStartDate,

      // Lead Date (fallback to createdAt)
      leadDate: item.leadDate || item.createdAt,

      tac: item.tac,
    }));

    return res.status(200).json({
      reportType: type || "travel",
      dateFieldUsed,

      data: formattedData,

      totalItems,
      currentPage: parsedPage,
      limit: parsedLimit,
      totalPages: Math.ceil(totalItems / parsedLimit),
    });
  } catch (error) {
    console.error("Monthly report error:", error);

    return res.status(500).json({
      message: "Server Error",
      error: error.message,
    });
  }
};
export const getPackagesSummaryReport = async (req, res) => {
  try {
    const { year } = req.query;

    if (!year) {
      return res.status(400).json({
        message: "Year is required",
      });
    }

    const parsedYear = parseInt(year);

    // 📅 Year Range
    const yearStart = new Date(parsedYear, 0, 1);
    const yearEnd = new Date(parsedYear + 1, 0, 1);

    // ✅ Package filter
    const yearlyMatch = {
      travelStartDate: { $gte: yearStart, $lt: yearEnd },
    };

    // ✅ Customer filter based on createdAt
    const customerYearlyMatch = {
      role: "customer",
      createdAt: { $gte: yearStart, $lt: yearEnd },
    };

    const [monthlyAgg, yearlyAgg, totalCustomers] = await Promise.all([
      // ✅ Monthly (Jan–Dec)
      Package.aggregate([
        { $match: yearlyMatch },

        {
          $lookup: {
            from: "users",
            localField: "userId",
            foreignField: "_id",
            as: "user",
          },
        },

        { $unwind: "$user" },

        {
          $match: {
            "user.role": "customer",
          },
        },

        {
          $group: {
            _id: { $month: "$travelStartDate" },
            totalTac: { $sum: "$tac" },
            totalTrips: { $sum: 1 },
            customers: { $addToSet: "$userId" },
          },
        },

        {
          $project: {
            _id: 0,
            month: "$_id",
            totalTac: 1,
            totalTrips: 1,
            totalCustomers: { $size: "$customers" },
          },
        },
      ]),

      // ✅ Yearly totals
      Package.aggregate([
        { $match: yearlyMatch },

        {
          $lookup: {
            from: "users",
            localField: "userId",
            foreignField: "_id",
            as: "user",
          },
        },

        { $unwind: "$user" },

        {
          $match: {
            "user.role": "customer",
          },
        },

        {
          $group: {
            _id: null,
            totalTacOfTheYear: { $sum: "$tac" },
            totalTripsSumOfTheYear: { $sum: 1 },
          },
        },

        {
          $project: {
            _id: 0,
            totalTacOfTheYear: 1,
            totalTripsSumOfTheYear: 1,
          },
        },
      ]),

      // ✅ Customers created in selected year
      User.countDocuments(customerYearlyMatch),
    ]);

    // ✅ Ensure all 12 months exist
    const fullYearMonths = Array.from({ length: 12 }, (_, i) => {
      const found = monthlyAgg.find((m) => m.month === i + 1);

      return (
        found || {
          month: i + 1,
          totalTac: 0,
          totalTrips: 0,
          totalCustomers: 0,
        }
      );
    });

    const yearly = {
      totalTacOfTheYear:
        yearlyAgg.length > 0 ? yearlyAgg[0].totalTacOfTheYear : 0,

      totalTripsSumOfTheYear:
        yearlyAgg.length > 0 ? yearlyAgg[0].totalTripsSumOfTheYear : 0,

      // ✅ Customers registered in that year
      totalCustomersOftheYear: totalCustomers,
    };

    return res.status(200).json({
      monthly: fullYearMonths,
      yearly,
    });
  } catch (error) {
    console.error("Summary report error:", error);

    return res.status(500).json({
      message: "Server Error",
      error: error.message,
    });
  }
};

export const getDashboardSummary = async (req, res) => {
  try {
    const [revenueResult, totalCustomers] = await Promise.all([
      // 🔥 Total Revenue (sum of tac)
      Package.aggregate([
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: "$tac" },
          },
        },
      ]),

      // 👥 Total Customers
      User.countDocuments({ role: "customer" }),
    ]);

    const totalRevenue = revenueResult[0]?.totalRevenue || 0;

    res.status(200).json({
      success: true,
      data: {
        totalRevenue,
        totalCustomers,
      },
    });
  } catch (error) {
    console.error("Dashboard summary error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

export const getEmployeeSummaryReport = async (req, res) => {
  try {
    const result = await Package.aggregate([
      {
        $group: {
          _id: {
            $toUpper: {
              $ifNull: [
                {
                  $cond: [{ $eq: ["$salesPerson", ""] }, null, "$salesPerson"],
                },
                "Unknown",
              ],
            },
          },
          totalTrips: { $sum: 1 },
          totalSales: { $sum: { $ifNull: ["$packageAmount", 0] } },
          totalTAC: { $sum: { $ifNull: ["$tac", 0] } },
        },
      },
      {
        $project: {
          _id: 0,
          salesPerson: "$_id",
          totalTrips: 1,
          totalSales: 1,
          totalTAC: 1,
        },
      },
      { $sort: { totalSales: -1 } },
    ]);

    return res.status(200).json({
      success: true,
      totalEmployees: result.length,
      data: result,
    });
  } catch (error) {
    console.error("Employee summary report error:", error);
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

export const getEmployeeDetailedReport = async (req, res) => {
  try {
    const { salesPerson, month, year, page = 1, limit = 10 } = req.query;

    if (!salesPerson) {
      return res.status(400).json({
        success: false,
        message: "salesPerson is required",
      });
    }

    const skip = (Number(page) - 1) * Number(limit);

    // Base match (case insensitive)
    let matchStage = {
      $expr: {
        $eq: [{ $toUpper: "$salesPerson" }, salesPerson.toUpperCase()],
      },
    };

    let isMonthly = false;

    // ✅ Monthly filter
    if (month && year) {
      isMonthly = true;

      const startDate = new Date(year, month - 1, 1);
      const endDate = new Date(year, month, 1);

      matchStage.travelStartDate = {
        $gte: startDate,
        $lt: endDate,
      };
    }

    // ✅ Year filter
    else if (year) {
      const startDate = new Date(year, 0, 1);
      const endDate = new Date(Number(year) + 1, 0, 1);

      matchStage.travelStartDate = {
        $gte: startDate,
        $lt: endDate,
      };
    }

    // 🔹 DATA WITH USER LOOKUP
    const data = await Package.aggregate([
      { $match: matchStage },

      {
        $lookup: {
          from: "users",
          localField: "userId",
          foreignField: "_id",
          as: "guestUser",
        },
      },
      {
        $unwind: {
          path: "$guestUser",
          preserveNullAndEmptyArrays: true,
        },
      },

      {
        $project: {
          _id: 0,
          travelStartDate: 1,
          guestId: 1,
          guestName: "$guestUser.name",
          destination: 1,
          packageAmount: { $ifNull: ["$packageAmount", 0] },
          tac: { $ifNull: ["$tac", 0] },
          salesPerson: {
            $toUpper: { $ifNull: ["$salesPerson", "UNKNOWN"] },
          },
        },
      },

      { $sort: { travelStartDate: -1 } },
      { $skip: skip },
      { $limit: Number(limit) },
    ]);

    // 🔹 TOTAL CALCULATION
    const totalsData = await Package.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: null,
          totalTrips: { $sum: 1 },
          totalSales: { $sum: { $ifNull: ["$packageAmount", 0] } },
          totalTAC: { $sum: { $ifNull: ["$tac", 0] } },
        },
      },
    ]);

    const totals = totalsData[0] || {
      totalTrips: 0,
      totalSales: 0,
      totalTAC: 0,
    };

    return res.status(200).json({
      success: true,

      filter: {
        salesPerson: salesPerson.toUpperCase(),
        month: month || null,
        year: year || null,
      },

      summary: isMonthly
        ? {
            monthlyTrips: totals.totalTrips,
            monthlyPackageAmount: totals.totalSales,
            monthlyTAC: totals.totalTAC,
          }
        : {
            totalTrips: totals.totalTrips,
            totalPackageAmount: totals.totalSales,
            totalTAC: totals.totalTAC,
          },

      pagination: {
        page: Number(page),
        limit: Number(limit),
        returned: data.length,
      },

      data,
    });
  } catch (error) {
    console.error("Monthly details error:", error);
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};
