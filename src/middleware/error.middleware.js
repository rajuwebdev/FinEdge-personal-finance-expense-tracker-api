const env = require("../config/env");

/**
 * Global error handler. Express recognizes this as error middleware because
 * it has four arguments: (err, req, res, next).
 *
 * Every controller and middleware calls next(error), so all responses pass
 * through here and share a consistent error structure:
 *
 *   { success: false, message: "...", errors?: [...] }
 */
const errorHandler = (err, req, res, next) => {
  if (res.headersSent) {
    // Express's default handler must finish the response if headers are
    // already sent (for example, a streaming response failed halfway).
    return next(err);
  }

  // Custom errors use statusCode; body-parser errors use status/statusCode.
  let statusCode = Number(err.statusCode || err.status) || 500;
  let message = err.message || "Internal server error";
  let details = err.details;
  let isOperational = err.isOperational === true;

  // express.json() throws these errors for malformed or oversized bodies.
  if (err.type === "entity.parse.failed") {
    statusCode = 400;
    message = "Malformed JSON in request body";
    details = undefined;
    isOperational = true;
  } else if (err.type === "entity.too.large") {
    statusCode = 413;
    message = "Request body is too large";
    details = undefined;
    isOperational = true;
  }

  if (!Number.isInteger(statusCode) || statusCode < 400 || statusCode > 599) {
    statusCode = 500;
  }

  // Log unexpected server errors with the full stack. Do not log validation
  // failures or other expected 4xx responses as server errors.
  if (!isOperational || statusCode >= 500) {
    if (!env.isTest) {
      console.error(`[error] ${req.method} ${req.originalUrl}`, err.stack || err);
    }
  }

  // Hide internal messages in production, but keep useful messages for the
  // learner-friendly development experience.
  if (statusCode >= 500 && env.isProduction) {
    message = "Internal server error";
    details = undefined;
  }

  const responseBody = {
    success: false,
    message,
  };

  if (details) {
    responseBody.errors = details;
  }

  res.status(statusCode).json(responseBody);
};

module.exports = errorHandler;
