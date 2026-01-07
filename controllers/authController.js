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
  const { name, email, phone, password, isAdmin, card_number } = req.body;

  try {
    const encryptedPassword = await encryptPassword(password);

    const existingUser = await User.findOne({
      $or: [{ phone }, { email }],
    });

    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: `User with this ${
          existingUser.email === email ? "email" : "phone"
        } already registered.`,
      });
    }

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

    // =====================
    // ✉ SEND EMAIL (NOT BACKGROUND)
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

    // SAME HTML YOU PASTED
    const htmlTemplate = `
      <meta name="color-scheme" content="light" />
      <meta name="supported-color-schemes" content="light" />

      <div style="background:#3B82F6;padding:20px;font-family:'Segoe UI',Arial,sans-serif;color-scheme:light;">
        <div style="max-width:520px;margin:auto;background:#ffffff;color:#000;border-radius:14px;padding:28px;box-shadow:0 6px 20px rgba(0,0,0,0.12);">
          <div style="text-align:center;margin-bottom:25px;">
            <img src="https://img1.wsimg.com/isteam/ip/bea11793-9b5c-4765-b880-30d219d9b9ea/main%20logo-c7c120f.png/:/rs=w:640,h:194,cg=true,m/cr=w:640,h:194/qt=q:95"
              alt="Bestours Planners Logo" style="max-width:180px;" />
          </div>

          <h2 style="font-size:18px;">Hi ${name},</h2>

          <p style="font-size:14px;">
            Welcome to <strong>Bestours family</strong>! Your Bestaro account has been created successfully.
          </p>

          <div style="background:#f3f4f6;padding:14px;border-radius:10px;font-size:14px;">
            <p><strong>Email:</strong> ${email}</p>
            <p><strong>Password:</strong> ${password}</p>
          </div>

          <div style="margin-top:25px;text-align:center;">
            <a href="https://bestours.in/"
              style="background:#3b82f6;color:#fff;text-decoration:none;padding:10px 22px;border-radius:8px;">
              Login Now
            </a>
          </div>

          <p style="margin-top:22px;font-size:12px;text-align:center;">
            Best Regards,<br/><strong>Team Bestours</strong>
          </p>
        </div>

        <p style="text-align:center;margin-top:12px;font-size:12px;color:#fff;">
          📞 Contact: <strong>+91 9778392081</strong>
        </p>

        <p style="text-align:center;margin-top:6px;font-size:11px;color:#fff;">
          © ${new Date().getFullYear()} Team Bestours. All rights reserved.
        </p>
      </div>
    `;

    // 🔥 NORMAL EMAIL SEND (WAIT)
    await transporter.sendMail({
      from: `"Welcome to Bestours" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: "Welcome to Bestour Planners 🎉",
      html: htmlTemplate, // ✅ DIRECT STRING
    });

    // 🟢 RESPONSE AFTER EMAIL
    return res.status(201).json({
      success: true,
      message: "User registered successfully",
      data: savedUser,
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
    console.log(password, user.password);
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
    // Get sum of all TAC in all packages
    const tacResult = await Package.aggregate([
      {
        $group: {
          _id: null,
          totalTac: { $sum: "$tac" },
        },
      },
    ]);

    const totalTac = tacResult[0]?.totalTac || 0;

    // Get all users (without passwords)
    const users = await User.find({}).select(
      "-password -access_token -refresh_token"
    );

    console.log("🗄️ Returning users + total TAC");

    res.status(200).json({
      totalTac, // <-- global sum of TAC
      users,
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
      isAdmin: 1,
      card_number: 1,
    };

    const userData = await User.findById(userId, projection);
    console.log(userData, "USSS");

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
    const userId = req.user.userId;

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
      return res.status(200).json({
        success: true,
        data: {
          user: {},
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
      destination,
      duration,
      hotels,
      numberOfMembers,
      packageAmount,
      tac,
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
      !tac ||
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
      tac: Number(tac),
      balanceCutoffDate,
      travelStartDate,
      travelEndDate,
      specialNote,
      balanceAmount,
      tac,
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
  console.log(req.params, "DEEL");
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

    const result = await Offer.aggregate([
      {
        $match: { userId },
      },
      {
        $lookup: {
          from: "packages",
          let: { uid: "$userId" },
          pipeline: [
            { $match: { $expr: { $eq: ["$userId", "$$uid"] } } },
            { $sort: { createdAt: -1 } },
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

    // 🟦 No offer exists → return default offer + packages + count
    if (!result || result.length === 0) {
      const packages = await Package.find({ userId }).sort({ createdAt: -1 });

      return res.status(200).json({
        userId,
        offerPercentage: 0,
        addAmountToWallet: 0,
        packages: packages,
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
  console.log(req.params, "DEEL");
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
