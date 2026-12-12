const ApiError = require("../utils/ApiError");
const { toPublicUser } = require("../models/user.model");
const userService = require("../services/user.service");
const { verifyToken } = require("../utils/token");

/**
 * Protect a route with JWT authentication.
 *
 * Clients must send:  Authorization: Bearer <token>
 * The token is obtained from POST /users/login.
 *
 * The authenticated user's ID is placed on req.user. Controllers and services
 * use that ID, not a userId from the request body, so one user cannot operate
 * on another user's data by changing a body/query parameter.
 */
const authenticate = async (req, res, next) => {
  try {
    const authorizationHeader = req.headers.authorization;

    if (!authorizationHeader) {
      throw ApiError.unauthorized(
        "Authentication required. Send an Authorization header with a Bearer token.",
      );
    }

    const match = authorizationHeader.match(/^Bearer\s+(.+)$/i);

    if (!match || !match[1].trim()) {
      throw ApiError.unauthorized(
        "Invalid Authorization header. Use: Authorization: Bearer <token>",
      );
    }

    let payload;

    try {
      payload = verifyToken(match[1].trim());
    } catch (error) {
      throw ApiError.unauthorized("Invalid or expired token");
    }

    if (!payload.userId || typeof payload.userId !== "string") {
      throw ApiError.unauthorized("Invalid token payload");
    }

    const user = await userService.getUserById(payload.userId);

    if (!user) {
      throw ApiError.unauthorized(
        "The user for this token no longer exists. Please register or log in again.",
      );
    }

    // Only safe fields are attached to the request object.
    req.user = toPublicUser(user);

    next();
  } catch (error) {
    next(error);
  }
};

module.exports = authenticate;
