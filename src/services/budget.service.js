const path = require("path");

const env = require("../config/env");
const ApiError = require("../utils/ApiError");
const fileStore = require("../utils/fileStore");
const { currentMonthString, roundMoney } = require("../utils/validators");
const {
  createBudget,
  updateBudget: applyBudgetUpdates,
} = require("../models/budget.model");
const transactionService = require("./transaction.service");

const BUDGETS_FILE = path.join(env.dataDir, "budgets.json");

const normalizeCategory = (category) => String(category).trim().toLowerCase();

const calculateSpending = (budget, transactions) => {
  return transactions
    .filter((transaction) => {
      return (
        transaction.type === "expense" &&
        normalizeCategory(transaction.category) ===
          normalizeCategory(budget.category) &&
        String(transaction.date).startsWith(budget.month)
      );
    })
    .reduce((total, transaction) => total + Number(transaction.amount || 0), 0);
};

/**
 * Combine the budget record with live spending data.
 *
 * status:
 * - on_track: less than 80% spent
 * - warning: 80%-100% spent
 * - over_budget: more than 100% spent
 */
const addSpending = (budget, transactions) => {
  const spent = calculateSpending(budget, transactions);
  const remaining = budget.amount - spent;
  const percentUsed =
    budget.amount > 0 ? (spent / budget.amount) * 100 : 0;

  let status = "on_track";

  if (spent > budget.amount) {
    status = "over_budget";
  } else if (spent >= budget.amount * 0.8) {
    status = "warning";
  }

  return {
    ...budget,
    spent: roundMoney(spent),
    remaining: roundMoney(remaining),
    percentUsed: roundMoney(percentUsed),
    status,
  };
};

const getBudgetById = async (id, userId) => {
  const budgets = await fileStore.readCollection(BUDGETS_FILE);
  const budget = budgets.find(
    (item) => item.id === id && item.userId === userId,
  );

  if (!budget) {
    throw ApiError.notFound("Budget not found");
  }

  const transactions = await transactionService.getTransactions(userId);

  return addSpending(budget, transactions);
};

const getBudgets = async (userId, { month } = {}) => {
  const [allBudgets, transactions] = await Promise.all([
    fileStore.readCollection(BUDGETS_FILE),
    transactionService.getTransactions(userId),
  ]);

  const budgets = allBudgets
    .filter(
      (budget) =>
        budget.userId === userId && (!month || budget.month === month),
    )
    .map((budget) => addSpending(budget, transactions))
    .sort(
      (a, b) =>
        b.month.localeCompare(a.month) ||
        a.category.localeCompare(b.category),
    );

  const totals = budgets.reduce(
    (result, budget) => {
      result.totalBudgeted += budget.amount;
      result.totalSpent += budget.spent;
      return result;
    },
    { totalBudgeted: 0, totalSpent: 0 },
  );

  return {
    budgets,
    totals: {
      totalBudgeted: roundMoney(totals.totalBudgeted),
      totalSpent: roundMoney(totals.totalSpent),
      remaining: roundMoney(totals.totalBudgeted - totals.totalSpent),
    },
  };
};

const createNewBudget = async (userId, { category, amount, month }) => {
  const budgetMonth = month || currentMonthString();

  const newBudget = await fileStore.updateCollection(
    BUDGETS_FILE,
    (budgets) => {
      const duplicate = budgets.find(
        (budget) =>
          budget.userId === userId &&
          budget.month === budgetMonth &&
          normalizeCategory(budget.category) === normalizeCategory(category),
      );

      if (duplicate) {
        throw ApiError.conflict(
          `A budget for ${category.trim()} in ${budgetMonth} already exists`,
        );
      }

      const budget = createBudget({
        userId,
        category,
        amount,
        month: budgetMonth,
      });

      budgets.push(budget);
      return budget;
    },
  );

  return getBudgetById(newBudget.id, userId);
};

const updateExistingBudget = async (id, userId, updates) => {
  await fileStore.updateCollection(BUDGETS_FILE, (budgets) => {
    const index = budgets.findIndex(
      (budget) => budget.id === id && budget.userId === userId,
    );

    if (index === -1) {
      throw ApiError.notFound("Budget not found");
    }

    const nextBudget = applyBudgetUpdates(budgets[index], updates);

    const duplicate = budgets.find(
      (budget) =>
        budget.id !== id &&
        budget.userId === userId &&
        budget.month === nextBudget.month &&
        normalizeCategory(budget.category) ===
          normalizeCategory(nextBudget.category),
    );

    if (duplicate) {
      throw ApiError.conflict(
        `A budget for ${nextBudget.category} in ${nextBudget.month} already exists`,
      );
    }

    budgets[index] = nextBudget;
  });

  return getBudgetById(id, userId);
};

module.exports = {
  getBudgets,
  getBudgetById,
  createBudget: createNewBudget,
  updateBudget: updateExistingBudget,
};
