const asyncHandler = require("../utils/asyncHandler");
const budgetService = require("../services/budget.service");

const createBudget = asyncHandler(async (req, res) => {
  const budget = await budgetService.createBudget(req.user.id, req.body);

  res.status(201).json({
    success: true,
    message: "Budget created successfully",
    data: budget,
  });
});

const getBudgets = asyncHandler(async (req, res) => {
  const { budgets, totals } = await budgetService.getBudgets(req.user.id, {
    month: req.query.month,
  });

  res.status(200).json({
    success: true,
    count: budgets.length,
    summary: totals,
    data: budgets,
  });
});

const updateBudget = asyncHandler(async (req, res) => {
  const budget = await budgetService.updateBudget(
    req.params.id,
    req.user.id,
    req.body,
  );

  res.status(200).json({
    success: true,
    message: "Budget updated successfully",
    data: budget,
  });
});

module.exports = {
  createBudget,
  getBudgets,
  updateBudget,
};
