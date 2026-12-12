const jwt = require("jsonwebtoken");

const env = require("../config/env");

/**
 * Create a signed JWT containing the user's ID.
 * The token is signed with JWT_SECRET from the environment.
 */
const signToken = (userId) => {
  return jwt.sign({ userId }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
};

/**
 * Verify a JWT. Throws if the token is invalid, expired, or signed with a
 * different secret. The auth middleware catches that error and returns 401.
 */
const verifyToken = (token) => {
  return jwt.verify(token, env.jwtSecret);
};

module.exports = {
  signToken,
  verifyToken,
};
