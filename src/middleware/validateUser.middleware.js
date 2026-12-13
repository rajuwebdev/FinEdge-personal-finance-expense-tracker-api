const {
  isPlainObject,
  isValidEmail,
  validationError,
} = require("../utils/validators");

const EMAIL_MAX_LENGTH = 254;
const NAME_MIN_LENGTH = 2;
const NAME_MAX_LENGTH = 100;
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_BYTES = 72; // bcrypt ignores bytes after 72

const CREATE_FIELDS = ["name", "email", "password"];
const LOGIN_FIELDS = ["email", "password"];

const validateCreateUser = (req, res, next) => {
  if (!isPlainObject(req.body)) {
    return next(
      validationError([
        { field: "body", message: "Request body must be a JSON object" },
      ]),
    );
  }

  const errors = [];
  const { name, email, password } = req.body;

  const unknownFields = Object.keys(req.body).filter(
    (field) => !CREATE_FIELDS.includes(field),
  );

  for (const field of unknownFields) {
    errors.push({ field, message: `Field '${field}' is not allowed` });
  }

  const trimmedName = typeof name === "string" ? name.trim() : "";
  const trimmedEmail = typeof email === "string" ? email.trim() : "";

  if (!trimmedName) {
    errors.push({ field: "name", message: "Name is required" });
  } else if (
    trimmedName.length < NAME_MIN_LENGTH ||
    trimmedName.length > NAME_MAX_LENGTH
  ) {
    errors.push({
      field: "name",
      message: `Name must be between ${NAME_MIN_LENGTH} and ${NAME_MAX_LENGTH} characters`,
    });
  }

  if (!trimmedEmail) {
    errors.push({ field: "email", message: "Email is required" });
  } else if (
    trimmedEmail.length > EMAIL_MAX_LENGTH ||
    !isValidEmail(trimmedEmail)
  ) {
    errors.push({ field: "email", message: "A valid email is required" });
  }

  if (typeof password !== "string" || !password) {
    errors.push({ field: "password", message: "Password is required" });
  } else if (password.length < PASSWORD_MIN_LENGTH) {
    errors.push({
      field: "password",
      message: `Password must be at least ${PASSWORD_MIN_LENGTH} characters`,
    });
  } else if (Buffer.byteLength(password, "utf8") > PASSWORD_MAX_BYTES) {
    errors.push({
      field: "password",
      message: "Password is too long (maximum 72 bytes)",
    });
  }

  if (errors.length > 0) {
    return next(validationError(errors));
  }

  // Whitelist the fields we accept. This prevents a client from injecting
  // fields such as passwordHash.
  req.body = {
    name: trimmedName,
    email: trimmedEmail.toLowerCase(),
    password,
  };

  next();
};

const validateLogin = (req, res, next) => {
  if (!isPlainObject(req.body)) {
    return next(
      validationError([
        { field: "body", message: "Request body must be a JSON object" },
      ]),
    );
  }

  const errors = [];
  const { email, password } = req.body;
  const trimmedEmail = typeof email === "string" ? email.trim() : "";

  const unknownFields = Object.keys(req.body).filter(
    (field) => !LOGIN_FIELDS.includes(field),
  );

  for (const field of unknownFields) {
    errors.push({ field, message: `Field '${field}' is not allowed` });
  }

  if (!trimmedEmail) {
    errors.push({ field: "email", message: "Email is required" });
  } else if (!isValidEmail(trimmedEmail)) {
    errors.push({ field: "email", message: "A valid email is required" });
  }

  if (typeof password !== "string" || !password) {
    errors.push({ field: "password", message: "Password is required" });
  } else if (Buffer.byteLength(password, "utf8") > PASSWORD_MAX_BYTES) {
    errors.push({
      field: "password",
      message: "Password is too long (maximum 72 bytes)",
    });
  }

  if (errors.length > 0) {
    return next(validationError(errors));
  }

  req.body = {
    email: trimmedEmail.toLowerCase(),
    password,
  };

  next();
};

module.exports = {
  validateCreateUser,
  validateLogin,
};
