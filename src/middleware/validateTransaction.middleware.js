const {
  amountValidationMessage,
  isPlainObject,
  isValidDateString,
  isValidMonthString,
  validationError,
} = require("../utils/validators");

const TRANSACTION_TYPES = ["income", "expense"];
const CATEGORY_MAX_LENGTH = 50;
const DESCRIPTION_MAX_LENGTH = 500;
const SEARCH_MAX_LENGTH = 100;

const CREATE_FIELDS = [
  "userId",
  "type",
  "amount",
  "category",
  "description",
  "date",
];
const UPDATE_FIELDS = ["type", "amount", "category", "description", "date"];
const QUERY_FIELDS = [
  "userId",
  "type",
  "category",
  "date",
  "month",
  "startDate",
  "endDate",
  "search",
];

const validateType = (value, errors) => {
  if (typeof value !== "string" || !TRANSACTION_TYPES.includes(value)) {
    errors.push({
      field: "type",
      message: "Type must be either income or expense",
    });
  }
};

const validateAmount = (value, errors) => {
  const message = amountValidationMessage(value);

  if (message) {
    errors.push({ field: "amount", message });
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

const validateDescription = (value, errors) => {
  if (typeof value !== "string") {
    errors.push({
      field: "description",
      message: "Description must be a string",
    });
  } else if (value.length > DESCRIPTION_MAX_LENGTH) {
    errors.push({
      field: "description",
      message: `Description must be at most ${DESCRIPTION_MAX_LENGTH} characters`,
    });
  }
};

const validateDate = (value, field, errors) => {
  if (!isValidDateString(value)) {
    errors.push({
      field,
      message: `${field} must be a valid date in YYYY-MM-DD format`,
    });
  }
};

const validateCreateTransaction = (req, res, next) => {
  if (!isPlainObject(req.body)) {
    return next(
      validationError([
        { field: "body", message: "Request body must be a JSON object" },
      ]),
    );
  }

  const errors = [];
  const { userId, type, amount, category, description, date } = req.body;

  const unknownFields = Object.keys(req.body).filter(
    (field) => !CREATE_FIELDS.includes(field),
  );

  for (const field of unknownFields) {
    errors.push({ field, message: `Field '${field}' is not allowed` });
  }

  if (userId !== undefined) {
    if (typeof userId !== "string" || !userId.trim()) {
      errors.push({ field: "userId", message: "userId must be a string" });
    }
  }

  if (type === undefined) {
    errors.push({ field: "type", message: "Type is required" });
  } else {
    validateType(type, errors);
  }

  if (amount === undefined) {
    errors.push({ field: "amount", message: "Amount is required" });
  } else {
    validateAmount(amount, errors);
  }

  if (category === undefined) {
    errors.push({ field: "category", message: "Category is required" });
  } else {
    validateCategory(category, errors);
  }

  if (description !== undefined) {
    validateDescription(description, errors);
  }

  if (date !== undefined) {
    validateDate(date, "date", errors);
  }

  if (errors.length > 0) {
    return next(validationError(errors));
  }

  req.body = {
    type,
    amount,
    category: category.trim(),
    description: typeof description === "string" ? description.trim() : "",
    ...(date !== undefined ? { date } : {}),
    ...(userId !== undefined ? { userId: userId.trim() } : {}),
  };

  next();
};

const validateUpdateTransaction = (req, res, next) => {
  if (!isPlainObject(req.body)) {
    return next(
      validationError([
        { field: "body", message: "Request body must be a JSON object" },
      ]),
    );
  }

  const errors = [];
  const providedFields = Object.keys(req.body);
  const updates = {};

  if (providedFields.includes("userId")) {
    errors.push({
      field: "userId",
      message: "userId cannot be changed; it is taken from the token",
    });
  }

  const unknownFields = providedFields.filter(
    (field) => field !== "userId" && !UPDATE_FIELDS.includes(field),
  );

  for (const field of unknownFields) {
    errors.push({ field, message: `Field '${field}' is not allowed` });
  }

  if (req.body.type !== undefined) {
    validateType(req.body.type, errors);
    updates.type = req.body.type;
  }

  if (req.body.amount !== undefined) {
    validateAmount(req.body.amount, errors);
    updates.amount = req.body.amount;
  }

  if (req.body.category !== undefined) {
    validateCategory(req.body.category, errors);

    if (typeof req.body.category === "string") {
      updates.category = req.body.category.trim();
    }
  }

  if (req.body.description !== undefined) {
    validateDescription(req.body.description, errors);

    if (typeof req.body.description === "string") {
      updates.description = req.body.description.trim();
    }
  }

  if (req.body.date !== undefined) {
    validateDate(req.body.date, "date", errors);
    updates.date = req.body.date;
  }

  const hasUpdateField = UPDATE_FIELDS.some(
    (field) => req.body[field] !== undefined,
  );

  if (!hasUpdateField) {
    errors.push({
      field: "body",
      message: "Provide at least one field to update",
    });
  }

  if (errors.length > 0) {
    return next(validationError(errors));
  }

  req.body = updates;
  next();
};

const validateTransactionQuery = (req, res, next) => {
  const query = req.query || {};
  const errors = [];
  const queryFields = Object.keys(query);

  const unknownFields = queryFields.filter(
    (field) => !QUERY_FIELDS.includes(field),
  );

  for (const field of unknownFields) {
    errors.push({
      field,
      message: `Query parameter '${field}' is not supported`,
    });
  }

  if (query.userId !== undefined) {
    if (typeof query.userId !== "string" || !query.userId.trim()) {
      errors.push({
        field: "userId",
        message: "userId query parameter must be a non-empty string",
      });
    }
  }

  if (query.type !== undefined) {
    validateType(query.type, errors);
  }

  if (query.category !== undefined) {
    validateCategory(query.category, errors);
  }

  if (query.date !== undefined) {
    validateDate(query.date, "date", errors);
  }

  if (query.month !== undefined) {
    if (!isValidMonthString(query.month)) {
      errors.push({
        field: "month",
        message: "month must be in YYYY-MM format",
      });
    }
  }

  if (query.startDate !== undefined) {
    validateDate(query.startDate, "startDate", errors);
  }

  if (query.endDate !== undefined) {
    validateDate(query.endDate, "endDate", errors);
  }

  if (
    typeof query.startDate === "string" &&
    typeof query.endDate === "string" &&
    isValidDateString(query.startDate) &&
    isValidDateString(query.endDate) &&
    query.startDate > query.endDate
  ) {
    errors.push({
      field: "startDate",
      message: "startDate cannot be after endDate",
    });
  }

  if (query.search !== undefined) {
    if (typeof query.search !== "string") {
      errors.push({ field: "search", message: "search must be a string" });
    } else if (query.search.length > SEARCH_MAX_LENGTH) {
      errors.push({
        field: "search",
        message: `search must be at most ${SEARCH_MAX_LENGTH} characters`,
      });
    }
  }

  if (errors.length > 0) {
    return next(validationError(errors));
  }

  next();
};

module.exports = {
  validateCreateTransaction,
  validateUpdateTransaction,
  validateTransactionQuery,
};
