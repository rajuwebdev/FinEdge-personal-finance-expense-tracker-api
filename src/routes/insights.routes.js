const express = require("express");

const insightsController = require("../controllers/insights.controller");
const authenticate = require("../middleware/auth.middleware");
const {
  validateInsightsQuery,
} = require("../middleware/validateInsights.middleware");

const router = express.Router();

router.use(authenticate);
router.get("/", validateInsightsQuery, insightsController.getInsights);

module.exports = router;
