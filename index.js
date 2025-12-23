import express from "express";
import "dotenv/config.js";
import { fileURLToPath } from "url";
import { dirname } from "path";
import path from "path";
import { createServer } from "http";
import cors from "cors"; // ✅ import cors

import router from "./routes/index.js";
import { mongo } from "./config/db.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const server = createServer(app);

const allowedOrigins = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "https://bestours.in",
  "https://www.bestours.in",
  "https://bestours-next-js.vercel.app",
];

app.use(
  cors({
    origin: function (origin, callback) {
      // allow server-to-server or Postman requests
      if (!origin) return callback(null, true);

      if (allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  })
);

// middlewares
app.use(express.json());
app.use("/api", router);
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// ✅ use 127.0.0.1 for local MongoDB
// const dbUrl = "mongodb://127.0.0.1:27017/besttoursdb";
const dbUrl = process.env.MONGO_URI;

// ✅ connect first, then start server
(async () => {
  await mongo(dbUrl);
  const PORT = process.env.PORT || 5000;
  server.listen(PORT, () => {
    console.log(`🚀 Server started on port 8000, connected DB ${dbUrl}`);
  });
})();
