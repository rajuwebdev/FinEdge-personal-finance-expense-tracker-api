const env = require("../config/env");

/**
 * Log one line per request after the response finishes.
 * We deliberately do not log request bodies, because they may contain
 * passwords or other sensitive data.
 */
const requestLogger = (req, res, next) => {
  if (env.isTest || !env.logRequests) {
    return next();
  }

  const startedAt = Date.now();

  res.on("finish", () => {
    const duration = Date.now() - startedAt;
    console.log(
      `${new Date().toISOString()} ${req.method} ${req.originalUrl} ` +
        `${res.statusCode} ${duration}ms`,
    );
  });

  next();
};

module.exports = requestLogger;
