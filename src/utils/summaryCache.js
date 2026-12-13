const cache = require("./cache");

// Summary cache keys are scoped by user. Keeping the format in one place
// ensures the summary service and transaction invalidation always agree.
const summaryCacheKey = (userId) => `summary:${userId}`;

// Any transaction change invalidates that user's cached summary.
const invalidateSummaryCache = (userId) => {
  cache.deleteByPrefix(summaryCacheKey(userId));
};

module.exports = {
  summaryCacheKey,
  invalidateSummaryCache,
};
