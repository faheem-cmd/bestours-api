import User from "../model/auth/user.model.js";
import Jwt from "jsonwebtoken";
import { checkPassword, encryptPassword } from "../services/MiscServices.js";
// import redis from "../config/redis.js";
import { Offer } from "../model/auth/offer.model.js";
import mongoose from "mongoose";
import Package from "../model/auth/package.model.js";

export const signUp = async (req, res) => {
  const { name, email, phone, password, isAdmin, card_number } = req.body;

  try {
    // Encrypt password
    const encryptedPassword = await encryptPassword(password);

    // Check if user already exists by phone or email
    const existingUser = await User.findOne({
      $or: [{ phone }, { email }, { card_number }],
    });

    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: `User with this ${
          existingUser.email === email
            ? "email"
            : existingUser.phone
            ? "phone"
            : "card number"
        } already registered.`,
      });
    }

    // Create new user (no image field here)
    const newUser = new User({
      name,
      email,
      phone,
      card_number,
      password: encryptedPassword,
      isAdmin: isAdmin || false,
      isActive: true,
    });

    const savedUser = await newUser.save();
    // await redis.del("users_list");

    return res.status(201).json({
      success: true,
      message: "User registered successfully",
      data: savedUser,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Something went wrong during registration",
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
    const payload = { user_id: user._id };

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
        role: user.isAdmin ? "admin" : "customer",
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

export const getAllUsers = async (req, res) => {
  try {
    // 1️⃣ Check Redis cache
    // const cachedUsers = await redis.get("users_list");

    // if (cachedUsers) {
    //   console.log("📦 Returning from Redis Cache");
    //   return res.status(200).json(JSON.parse(cachedUsers));
    // }

    // 2️⃣ Fetch from MongoDB
    const users = await User.find({}).select(
      "-password -access_token -refresh_token"
    );

    // 3️⃣ Store in Redis for 10 minutes
    // await redis.set("users_list", JSON.stringify(users));

    console.log("🗄️ Returning from MongoDB & caching");

    res.status(200).json(users);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
};

export const getUserProfile = async (req, res) => {
  const user_id = req.user.user_id;

  try {
    // Redis key for this user
    // const cacheKey = `user_profile_${user_id}`;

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
      isAdmin: 1,
      card_number: 1,
    };

    const userData = await User.findById(user_id, projection);

    if (!userData) {
      return res.status(404).json({ message: "User not found" });
    }

    // 3️⃣ Store in Cache for 10 minutes (600 seconds)
    // await redis.setEx(cacheKey, 600, JSON.stringify(userData));

    console.log("🗄️ User profile fetched from MongoDB & cached");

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
  try {
    const { id } = req.params;

    const user = await User.findById(id).select(
      "-password -access_token -refresh_token"
    );

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    await User.findByIdAndDelete(id);
    // await redis.del("users_list");

    res.status(200).json({
      success: true,
      message: "User deleted successfully",
      deletedUser: user,
    });
  } catch (err) {
    console.error("Delete user error:", err);
    res.status(500).json({ error: "Server error" });
  }
};

export const updateUserProfile = async (req, res) => {
  try {
    const user_id = req.user.user_id;

    const { name, phone, email, id, isAdmin, card_number } = req.body;

    // validation (optional)
    if (!name && !phone && !email && !isAdmin) {
      return res.status(400).json({
        status: 400,
        success: false,
        message: "Nothing to update",
      });
    }

    const updatedUser = await User.findByIdAndUpdate(
      id,
      { $set: { name, phone, email, isAdmin, card_number } },
      {
        new: true,
        select: "_id name phone email isAdmin",
      }
    );
    // await redis.del("users_list");
    // await redis.del(`user_profile_${user_id}`);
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

// add percentage and amount wallet section - add  sum of total rtevanue by indiisdual customer

export const updateUserOffer = async (req, res) => {
  try {
    // const userId = req.user.user_id; // from auth middleware
    const { userId, offerPercentage, addAmountToWallet } = req.body;

    const updated = await Offer.findOneAndUpdate(
      { user_id: userId }, // FIND by user
      {
        user_id: userId,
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
    console.log(error);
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

    const result = await Offer.aggregate([
      { $match: { user_id: new mongoose.Types.ObjectId(userId) } },

      // Join user data
      {
        $lookup: {
          from: "users",
          localField: "user_id",
          foreignField: "_id",
          as: "user",
        },
      },
      { $unwind: { path: "$user", preserveNullAndEmptyArrays: true } },

      // Join Package data and count
      {
        $lookup: {
          from: "packages",
          localField: "user_id",
          foreignField: "userId",
          as: "packages",
        },
      },

      // Add packageCount + totalRevenue field
      {
        $addFields: {
          packageCount: { $size: "$packages" },
          totalRevenue: {
            $sum: {
              $map: {
                input: "$packages",
                in: { $toDouble: "$$this.packageAmount" }, // convert if stored as string
              },
            },
          },
        },
      },

      // Select only required fields
      {
        $project: {
          _id: 0,
          user: {
            name: "$user.name",
            card_number: "$user.card_number",
          },
          offer: {
            user_id: "$user_id",
            offerPercentage: { $ifNull: ["$offerPercentage", 0] },
            addAmountToWallet: { $ifNull: ["$addAmountToWallet", 0] },
          },
          packageCount: 1,
          totalRevenue: 1,
        },
      },
    ]);

    if (result.length === 0) {
      return res.status(200).json({
        success: true,
        data: {
          user: {},
          offer: {
            user_id: userId,
            offerPercentage: 0,
            addAmountToWallet: 0,
          },
          packageCount: 0,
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
//     const userId = req.params.userId; // From URL params

//     // Validate
//     if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
//       return res.status(400).json({
//         success: false,
//         message: "Invalid or missing User ID",
//       });
//     }

//     // Fetch user offer
//     let offer = await Offer.findOne({ user_id: userId });

//     // If not found → send default structure
//     if (!offer) {
//       offer = {
//         user_id: userId,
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
      destination,
      duration,
      hotels,
      numberOfMembers,
      packageAmount,
      advanceAmount,
      balanceCutoffDate,
      travelStartDate,
      travelEndDate,
      specialNote,
      balanceAmount,
    } = req.body;

    if (
      !userId ||
      !destination ||
      !duration ||
      !numberOfMembers ||
      !packageAmount ||
      !travelStartDate
    ) {
      return res.status(400).json({
        success: false,
        message: "All required fields must be provided",
      });
    }

    const newPackage = await Package.create({
      userId,
      destination,
      duration,
      hotels,
      numberOfMembers: Number(numberOfMembers),
      packageAmount: Number(packageAmount),
      advanceAmount: Number(advanceAmount),
      balanceCutoffDate,
      travelStartDate,
      travelEndDate,
      specialNote,
      balanceAmount,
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

// UPDATE Package
export const updatePackage = async (req, res) => {
  try {
    const updated = await Package.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId }, // ensure user owns it
      req.body,
      { new: true }
    );

    if (!updated) return res.status(404).json({ message: "Package not found" });

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// DELETE Package
export const deletePackage = async (req, res) => {
  try {
    const deleted = await Package.findOneAndDelete({
      _id: req.params.id,
      userId: req.userId,
    });

    if (!deleted) return res.status(404).json({ message: "Package not found" });

    res.json({ message: "Package deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
