const express = require("express");

const summaryController = require("../controllers/summary.controller");
const authenticate = require("../middleware/auth.middleware");
const {
  validateSummaryQuery,
} = require("../middleware/validateSummary.middleware");

const router = express.Router();

router.use(authenticate);
router.get("/", validateSummaryQuery, summaryController.getSummary);

module.exports = router;
