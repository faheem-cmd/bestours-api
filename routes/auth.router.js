import bodyParser from "body-parser";
import express from "express";
import session from "express-session";
import multer from "multer";
import path from "path";

import {
  createPackage,
  createReferral,
  deletePackage,
  deleteReferral,
  deleteUser,
  generatePackageInvoice,
  getAllUsers,
  getDashboardSummary,
  getEmployeeDetailedReport,
  getEmployeeSummaryReport,
  getPackagesByMonthReport,
  getPackagesSummaryReport,
  getUpcomingPackages,
  getUserOffer,
  getUserPackage,
  getUserPackagesAndOffer,
  getUserProfile,
  getUserReferral,
  getUserReferrals,
  login,
  resetPassword,
  sendContactMail,
  sendForgotOtp,
  sendInvoiceMail,
  signUp,
  updatePackage,
  updateReferral,
  updateUserOffer,
  updateUserProfile,
  verifyForgotOtp,
  verifyToken,
} from "../controllers/authController.js";
import { accessToken } from "../middlewares/authMiddleWare.js";

var authRouter = express();
authRouter.use(bodyParser.json());
authRouter.use(express.static("/uploads"));

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "./uploads");
  },
  filename: function (req, file, cb) {
    cb(
      null,
      file.fieldname + "-" + Date.now() + path.extname(file.originalname)
    );
  },
});

authRouter.use(
  session({
    secret: process.env.ACCESS_KEY,
    resave: false,
    saveUninitialized: true,
    cookie: { secure: false }, // set to true if using HTTPS
  })
);

const upload = multer({ storage: storage });

authRouter.post("/signUp", accessToken, signUp);
authRouter.post("/login", login);
authRouter.get("/users", accessToken, getAllUsers);
authRouter.get("/profile", accessToken, getUserProfile);
authRouter.delete("/users/:id", deleteUser);
authRouter.put("/user/profile", accessToken, updateUserProfile);
authRouter.post("/offer", updateUserOffer);
authRouter.get("/offer/:userId", getUserOffer);
authRouter.post("/create-package", createPackage);
authRouter.get("/package/:userId", getUserPackage);
authRouter.put("/update-package", updatePackage);
authRouter.delete("/delete-package/:id", deletePackage);
authRouter.get("/user-package", accessToken, getUserPackagesAndOffer);
authRouter.post("/send-mail", sendContactMail);
authRouter.post("/send-otp", sendForgotOtp);
authRouter.post("/verify-otp", verifyForgotOtp);
authRouter.post("/reset-password", resetPassword);
authRouter.post("/reset-mail-send", resetPassword);
authRouter.post("/create-referral", createReferral);
authRouter.get("/referral/:userId", getUserReferral);
authRouter.put("/update-referral", updateReferral);
authRouter.delete("/delete-referral/:id", deleteReferral);
authRouter.get("/referrals", accessToken, getUserReferrals);
authRouter.post("/verify-google", verifyToken);
authRouter.get("/invoice/:packageId", generatePackageInvoice);
authRouter.post("/invoice/send-mail", sendInvoiceMail);
authRouter.get("/upcoming", getUpcomingPackages);
authRouter.get("/reports/packages/monthly", getPackagesByMonthReport);
authRouter.get("/packages/summary", getPackagesSummaryReport);
authRouter.get("/dashboard-summary", getDashboardSummary);
authRouter.get("/getEmployeeSummaryReport", getEmployeeSummaryReport);
authRouter.get("/reports/monthly-details", getEmployeeDetailedReport);

// authRouter.get("/all-users", accessToken, getAllUsers);
// authRouter.get("/profile", accessToken, getUserProfile);
// authRouter.post("/refresh", refreshToken);
// authRouter.patch("/update", updatePassword);
// authRouter.post("/create", create);
// authRouter.get("/get", get);
// authRouter.patch("/update/:id", update);
// authRouter.patch("/remo/:id", remove);
// authRouter.delete("/table/:id", table);
// authRouter.get("/get/:id", getById);
// authRouter.patch("/assign/:id", assign);

// authRouter.post("/send-request/", accessToken, sendRequest);
// authRouter.get("/get-request/", accessToken, getFriendRequest);
// authRouter.patch("/accept/", accessToken, acceptRequest);
// authRouter.get("/mutual/", accessToken, getMutualFriends);

export default authRouter;
