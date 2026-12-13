const { validationError } = require("../utils/validators");

/**
 * The summary endpoint currently has no supported query parameters.
 * Rejecting them explicitly is safer than silently ignoring a filter such as
 * ?startDate=... and returning all-time totals.
 */
const validateSummaryQuery = (req, res, next) => {
  const query = req.query || {};
  const unsupportedFields = Object.keys(query);

  if (unsupportedFields.length === 0) {
    return next();
  }

  return next(
    validationError(
      unsupportedFields.map((field) => ({
        field,
        message: `Query parameter '${field}' is not supported`,
      })),
    ),
  );
};

module.exports = {
  validateSummaryQuery,
};
