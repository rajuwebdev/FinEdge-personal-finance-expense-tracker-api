const {
  isValidMonthString,
  validationError,
} = require("../utils/validators");

const QUERY_FIELDS = ["month"];

const validateInsightsQuery = (req, res, next) => {
  const query = req.query || {};
  const errors = [];

  for (const field of Object.keys(query)) {
    if (!QUERY_FIELDS.includes(field)) {
      errors.push({
        field,
        message: `Query parameter '${field}' is not supported`,
      });
    }
  }

  if (query.month !== undefined && !isValidMonthString(query.month)) {
    errors.push({
      field: "month",
      message: "month must be in YYYY-MM format",
    });
  }

  if (errors.length > 0) {
    return next(validationError(errors));
  }

  return next();
};

module.exports = {
  validateInsightsQuery,
};
