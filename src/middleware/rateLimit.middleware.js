const { rateLimit } = require("express-rate-limit");

const env = require("../config/env");

/**
 * Basic protection against request floods.
 *
 * In tests the limiter is skipped so test order can never cause a 429.
 * In production, put this behind a reverse proxy and configure the proxy
 * correctly so the real client IP is detected.
 */
const apiLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  limit: env.rateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.isTest,
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      message: "Too many requests. Please try again later.",
    });
  },
});

module.exports = apiLimiter;
