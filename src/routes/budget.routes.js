const express = require("express");

const budgetController = require("../controllers/budget.controller");
const authenticate = require("../middleware/auth.middleware");
const {
  validateCreateBudget,
  validateUpdateBudget,
  validateBudgetQuery,
} = require("../middleware/validateBudget.middleware");

const router = express.Router();

router.use(authenticate);

// List budgets, optionally by month (YYYY-MM)
router.get("/", validateBudgetQuery, budgetController.getBudgets);

// Create a budget
router.post("/", validateCreateBudget, budgetController.createBudget);

// Update a budget
router.patch("/:id", validateUpdateBudget, budgetController.updateBudget);

module.exports = router;
