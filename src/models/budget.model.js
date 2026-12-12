const { randomUUID } = require("crypto");

const {
  currentMonthString,
  roundMoney,
} = require("../utils/validators");

/**
 * A budget belongs to one user, one category, and one month.
 * Example: Food budget of 5000 for 2026-12.
 */
const createBudget = ({ userId, category, amount, month }) => {
  const now = new Date().toISOString();

  return {
    id: randomUUID(),
    userId,
    category: category.trim(),
    amount: roundMoney(amount),
    month: month || currentMonthString(),
    createdAt: now,
    updatedAt: now,
  };
};

const updateBudget = (existingBudget, updates) => {
  const nextBudget = { ...existingBudget };

  if (updates.category !== undefined) {
    nextBudget.category = updates.category.trim();
  }

  if (updates.amount !== undefined) {
    nextBudget.amount = roundMoney(updates.amount);
  }

  if (updates.month !== undefined) {
    nextBudget.month = updates.month;
  }

  nextBudget.updatedAt = new Date().toISOString();

  return nextBudget;
};

module.exports = {
  createBudget,
  updateBudget,
};
