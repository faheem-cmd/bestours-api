// import { createClient } from "redis";

// const redis = createClient({
//   url: "redis://127.0.0.1:6379",
// });

// redis.on("error", (err) => console.error("❌ Redis Error:", err));
// redis.on("connect", () => console.log("🟢 Redis Connected"));

// await redis.connect();

// export default redis;
import { Redis } from "@upstash/redis";

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN,
});

export default redis;
