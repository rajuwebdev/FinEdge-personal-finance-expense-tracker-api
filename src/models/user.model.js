const { randomUUID } = require("crypto");

/**
 * The user model describes the shape of a stored user.
 * Note: passwordHash is stored, but it must never be returned by an API.
 */
const createUser = ({ name, email, passwordHash }) => {
  return {
    id: randomUUID(),
    name: name.trim(),
    email: email.trim().toLowerCase(),
    passwordHash,
    createdAt: new Date().toISOString(),
  };
};

/**
 * Convert a stored user into the safe object that can be sent to clients.
 * This explicitly picks fields instead of deleting passwordHash, so a future
 * sensitive field is not accidentally exposed.
 */
const toPublicUser = (user) => {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
};

module.exports = {
  createUser,
  toPublicUser,
};
