const asyncHandler = require("../utils/asyncHandler");
const insightsService = require("../services/insights.service");

const getInsights = asyncHandler(async (req, res) => {
  const insights = await insightsService.getInsights(req.user.id, {
    month: req.query.month,
  });

  res.status(200).json({
    success: true,
    data: insights,
  });
});

module.exports = {
  getInsights,
};
