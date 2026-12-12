const path = require("path");
const bcrypt = require("bcryptjs");

const env = require("../config/env");
const ApiError = require("../utils/ApiError");
const fileStore = require("../utils/fileStore");
const { signToken } = require("../utils/token");
const { createUser, toPublicUser } = require("../models/user.model");

const USERS_FILE = path.join(env.dataDir, "users.json");

const getUsers = () => {
  return fileStore.readCollection(USERS_FILE);
};

const getUserById = async (id) => {
  const users = await getUsers();
  return users.find((user) => user.id === id) || null;
};

const getUserByEmail = async (email) => {
  const users = await getUsers();
  const normalizedEmail = email.trim().toLowerCase();

  return (
    users.find((user) => user.email.toLowerCase() === normalizedEmail) || null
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
  const normalizedEmail = email.trim().toLowerCase();

  const newUser = await fileStore.updateCollection(USERS_FILE, (users) => {
    const duplicate = users.find(
      (user) => user.email.toLowerCase() === normalizedEmail,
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

  if (!user) {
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
