const ApiError = require("./ApiError");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

const isPlainObject = (value) => {
  return value !== null && typeof value === "object" && !Array.isArray(value);
};

const isValidEmail = (value) => {
  if (typeof value !== "string") {
    return false;
  }

  const email = value.trim();

  return email.length <= 254 && EMAIL_PATTERN.test(email);
};

// Validates a real calendar date in YYYY-MM-DD format.
// This rejects impossible dates such as 2026-02-30.
const isValidDateString = (value) => {
  if (typeof value !== "string" || !DATE_PATTERN.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

// Validates YYYY-MM, for example 2026-12.
const isValidMonthString = (value) => {
  return typeof value === "string" && MONTH_PATTERN.test(value);
};

const currentDateString = () => new Date().toISOString().slice(0, 10);
const currentMonthString = () => new Date().toISOString().slice(0, 7);

// Money is stored as a number with at most two decimal places.
// This is simple and readable, but floating-point math is not ideal for
// real financial systems (a future version could store integer paise/cents).
const roundMoney = (value) => {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
};

// Shared amount validation for transactions and budgets. Returns a message
// when invalid, or null when the value is safe to store.
const amountValidationMessage = (value) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return "Amount must be a positive number";
  }

  const rounded = roundMoney(value);

  if (!Number.isFinite(rounded)) {
    return "Amount is too large";
  }

  if (rounded <= 0) {
    return "Amount must be at least 0.01";
  }

  return null;
};

const validationError = (errors) => {
  return ApiError.badRequest("Validation failed", errors);
};

module.exports = {
  isPlainObject,
  isValidEmail,
  isValidDateString,
  isValidMonthString,
  currentDateString,
  currentMonthString,
  roundMoney,
  amountValidationMessage,
  validationError,
};
