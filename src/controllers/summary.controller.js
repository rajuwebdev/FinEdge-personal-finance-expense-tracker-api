const asyncHandler = require("../utils/asyncHandler");
const summaryService = require("../services/summary.service");

const getSummary = asyncHandler(async (req, res) => {
  const { summary, cacheHit } = await summaryService.getSummary(req.user.id);

  // A small, visible demonstration of the TTL cache.
  res.set("X-Summary-Cache", cacheHit ? "HIT" : "MISS");

  res.status(200).json({
    success: true,
    data: summary,
  });
});

module.exports = {
  getSummary,
};
