/**
 * ApiError represents an error that is safe to send to an API client.
 *
 * statusCode: the HTTP status code (400, 401, 404, ...)
 * details: optional extra information, such as field validation errors
 * isOperational: true when the error is expected (bad input, missing resource)
 *                rather than an unexpected programming/database failure
 */
class ApiError extends Error {
  constructor(statusCode, message, { details, isOperational = true } = {}) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.details = details;
    this.isOperational = isOperational;

    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(message, details) {
    return new ApiError(400, message, { details });
  }

  static unauthorized(message = "Authentication required") {
    return new ApiError(401, message);
  }

  static forbidden(message = "You do not have permission to perform this action") {
    return new ApiError(403, message);
  }

  static notFound(message = "Resource not found") {
    return new ApiError(404, message);
  }

  static conflict(message) {
    return new ApiError(409, message);
  }

  static internal(message = "Internal server error") {
    return new ApiError(500, message, { isOperational: false });
  }
}

module.exports = ApiError;
