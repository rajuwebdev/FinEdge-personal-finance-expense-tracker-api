const {
  isPlainObject,
  isValidMonthString,
  roundMoney,
  validationError,
} = require("../utils/validators");

const CATEGORY_MAX_LENGTH = 50;
const CREATE_FIELDS = ["category", "amount", "month"];
const UPDATE_FIELDS = ["category", "amount", "month"];

const validateAmount = (value, errors) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    errors.push({
      field: "amount",
      message: "Amount must be a positive number",
    });
  } else if (roundMoney(value) <= 0) {
    // Amounts smaller than half a paisa/cent round to zero.
    errors.push({
      field: "amount",
      message: "Amount must be at least 0.01",
    });
  }
};

const validateCategory = (value, errors) => {
  if (typeof value !== "string" || !value.trim()) {
    errors.push({ field: "category", message: "Category is required" });
  } else if (value.trim().length > CATEGORY_MAX_LENGTH) {
    errors.push({
      field: "category",
      message: `Category must be at most ${CATEGORY_MAX_LENGTH} characters`,
    });
  }
};

const validateMonth = (value, errors) => {
  if (!isValidMonthString(value)) {
    errors.push({ field: "month", message: "month must be in YYYY-MM format" });
  }
};

const validateCreateBudget = (req, res, next) => {
  if (!isPlainObject(req.body)) {
    return next(
      validationError([
        { field: "body", message: "Request body must be a JSON object" },
      ]),
    );
  }

  const errors = [];
  const { category, amount, month } = req.body;

  if (category === undefined) {
    errors.push({ field: "category", message: "Category is required" });
  } else {
    validateCategory(category, errors);
  }

  if (amount === undefined) {
    errors.push({ field: "amount", message: "Amount is required" });
  } else {
    validateAmount(amount, errors);
  }

  if (month !== undefined) {
    validateMonth(month, errors);
  }

  const unknownFields = Object.keys(req.body).filter(
    (field) => !CREATE_FIELDS.includes(field),
  );

  for (const field of unknownFields) {
    errors.push({ field, message: `Field '${field}' is not allowed` });
  }

  if (errors.length > 0) {
    return next(validationError(errors));
  }

  req.body = {
    category: category.trim(),
    amount,
    ...(month !== undefined ? { month } : {}),
  };

  next();
};

const validateUpdateBudget = (req, res, next) => {
  if (!isPlainObject(req.body)) {
    return next(
      validationError([
        { field: "body", message: "Request body must be a JSON object" },
      ]),
    );
  }

  const errors = [];
  const updates = {};

  if (req.body.category !== undefined) {
    validateCategory(req.body.category, errors);

    if (typeof req.body.category === "string") {
      updates.category = req.body.category.trim();
    }
  }

  if (req.body.amount !== undefined) {
    validateAmount(req.body.amount, errors);
    updates.amount = req.body.amount;
  }

  if (req.body.month !== undefined) {
    validateMonth(req.body.month, errors);
    updates.month = req.body.month;
  }

  const hasUpdateField = UPDATE_FIELDS.some(
    (field) => req.body[field] !== undefined,
  );

  if (!hasUpdateField) {
    errors.push({
      field: "body",
      message: "Provide at least one of: category, amount, month",
    });
  }

  const unknownFields = Object.keys(req.body).filter(
    (field) => !UPDATE_FIELDS.includes(field),
  );

  for (const field of unknownFields) {
    errors.push({ field, message: `Field '${field}' is not allowed` });
  }

  if (errors.length > 0) {
    return next(validationError(errors));
  }

  req.body = updates;
  next();
};

const validateBudgetQuery = (req, res, next) => {
  const query = req.query || {};
  const errors = [];
  const unknownFields = Object.keys(query).filter((field) => field !== "month");

  for (const field of unknownFields) {
    errors.push({
      field,
      message: `Query parameter '${field}' is not supported`,
    });
  }

  if (query.month !== undefined) {
    validateMonth(query.month, errors);
  }

  if (errors.length > 0) {
    return next(validationError(errors));
  }

  next();
};

module.exports = {
  validateCreateBudget,
  validateUpdateBudget,
  validateBudgetQuery,
};
