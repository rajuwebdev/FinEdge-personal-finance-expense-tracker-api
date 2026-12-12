const ApiError = require("../utils/ApiError");

/**
 * Runs when no route matched. It creates a 404 ApiError and passes it to the
 * global error handler so every error response has the same shape.
 */
const notFound = (req, res, next) => {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
};

module.exports = notFound;
