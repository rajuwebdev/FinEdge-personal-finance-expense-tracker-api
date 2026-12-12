const path = require("path");
const crypto = require("crypto");

// Load .env once, without overriding variables that were already set
// (for example, variables supplied by the test runner or hosting platform).
// Tests do not need the developer's .env file at all.
if (process.env.NODE_ENV !== "test") {
  require("dotenv").config({ quiet: true });
}

const nodeEnv = process.env.NODE_ENV || "development";
const projectRoot = path.resolve(__dirname, "../..");

const parseInteger = (name, fallback, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) => {
  const rawValue = process.env[name];

  if (rawValue === undefined || rawValue === "") {
    return fallback;
  }

  const value = Number(rawValue);

  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}`);
  }

  return value;
};

let jwtSecret = process.env.JWT_SECRET;

if (!jwtSecret) {
  if (nodeEnv === "production") {
    throw new Error(
      "JWT_SECRET is required in production. Add it to your environment variables.",
    );
  }

  // Development convenience: the API can start without a JWT secret.
  // The generated secret is temporary, so existing tokens stop working
  // whenever the server restarts. Set JWT_SECRET for stable local logins.
  jwtSecret = crypto.randomBytes(32).toString("hex");

  console.warn(
    "[config] JWT_SECRET is not set. Using a temporary development secret. " +
      "Set JWT_SECRET in your environment to keep tokens valid across restarts.",
  );
} else if (Buffer.byteLength(jwtSecret, "utf8") < 32) {
  if (nodeEnv === "production") {
    throw new Error("JWT_SECRET must be at least 32 characters in production");
  }

  console.warn(
    "[config] JWT_SECRET is shorter than 32 characters. " +
      "Use a longer random value for real deployments.",
  );
}

const dataDir = process.env.DATA_DIR
  ? path.resolve(projectRoot, process.env.DATA_DIR)
  : path.join(projectRoot, "data");

const env = {
  nodeEnv,
  isProduction: nodeEnv === "production",
  isTest: nodeEnv === "test",
  port: parseInteger("PORT", 3000, { min: 1, max: 65535 }),
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "1d",
  dataDir,
  bcryptRounds: parseInteger("BCRYPT_ROUNDS", 10, { min: 4, max: 15 }),
  summaryCacheTtlMs: parseInteger("SUMMARY_CACHE_TTL_MS", 30000, { min: 0 }),
  rateLimitWindowMs: parseInteger("RATE_LIMIT_WINDOW_MS", 15 * 60 * 1000, {
    min: 1000,
  }),
  rateLimitMax: parseInteger("RATE_LIMIT_MAX", 100, { min: 1 }),
  corsOrigin: process.env.CORS_ORIGIN || "*",
  logRequests: process.env.LOG_REQUESTS !== "false",
  bodyLimit: process.env.BODY_LIMIT || "10kb",
};

module.exports = Object.freeze(env);
