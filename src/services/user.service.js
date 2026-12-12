const path = require("path");
const { randomBytes } = require("crypto");
const bcrypt = require("bcryptjs");

const env = require("../config/env");
const ApiError = require("../utils/ApiError");
const fileStore = require("../utils/fileStore");
const { signToken } = require("../utils/token");
const { createUser, toPublicUser } = require("../models/user.model");

const USERS_FILE = path.join(env.dataDir, "users.json");

// Used only to keep login timing similar for unknown emails. It is not a
// credential and is regenerated on every server start.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(
  randomBytes(32).toString("hex"),
  env.bcryptRounds,
);

const normalizeEmail = (email) => {
  return typeof email === "string" ? email.trim().toLowerCase() : "";
};

const getUsers = () => {
  return fileStore.readCollection(USERS_FILE);
};

const getUserById = async (id) => {
  const users = await getUsers();
  return users.find((user) => user.id === id) || null;
};

const getUserByEmail = async (email) => {
  const normalizedEmail = normalizeEmail(email);

  if (!normalizedEmail) {
    return null;
  }

  const users = await getUsers();

  return (
    users.find(
      (user) =>
        typeof user.email === "string" &&
        normalizeEmail(user.email) === normalizedEmail,
    ) || null
  );
};

/**
 * Register a user:
 * 1. Hash the password (never store the plain password).
 * 2. Check for a duplicate email inside the file lock.
 * 3. Add the user and write the file.
 * 4. Return only the public fields.
 */
const registerUser = async ({ name, email, password }) => {
  const passwordHash = await bcrypt.hash(password, env.bcryptRounds);
  const normalizedEmail = normalizeEmail(email);

  const newUser = await fileStore.updateCollection(USERS_FILE, (users) => {
    const duplicate = users.find(
      (user) =>
        typeof user.email === "string" &&
        normalizeEmail(user.email) === normalizedEmail,
    );

    if (duplicate) {
      throw ApiError.conflict("Email already registered");
    }

    const user = createUser({
      name,
      email: normalizedEmail,
      passwordHash,
    });

    users.push(user);
    return user;
  });

  return toPublicUser(newUser);
};

/**
 * Verify credentials and return a signed JWT.
 * Both an unknown email and a wrong password return the same generic message
 * so attackers cannot discover which emails are registered.
 */
const loginUser = async ({ email, password }) => {
  const user = await getUserByEmail(email);

  if (!user || typeof user.passwordHash !== "string") {
    // Perform a bcrypt comparison even for unknown emails so response timing
    // does not obviously reveal whether an address is registered.
    await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
    throw ApiError.unauthorized("Invalid email or password");
  }

  const passwordMatches = await bcrypt.compare(password, user.passwordHash);

  if (!passwordMatches) {
    throw ApiError.unauthorized("Invalid email or password");
  }

  return {
    token: signToken(user.id),
    tokenType: "Bearer",
    expiresIn: env.jwtExpiresIn,
    user: toPublicUser(user),
  };
};

module.exports = {
  getUserById,
  registerUser,
  loginUser,
};
