const { randomUUID } = require("crypto");

const {
  currentDateString,
  roundMoney,
} = require("../utils/validators");

/**
 * Build a new transaction record.
 * userId always comes from the authenticated user, never directly from an
 * untrusted request body.
 */
const createTransaction = ({
  userId,
  type,
  amount,
  category,
  description,
  date,
}) => {
  const now = new Date().toISOString();

  return {
    id: randomUUID(),
    userId,
    type,
    amount: roundMoney(amount),
    category: category.trim(),
    description: typeof description === "string" ? description.trim() : "",
    date: date || currentDateString(),
    createdAt: now,
    updatedAt: now,
  };
};

/**
 * Apply only supported fields to an existing transaction.
 * The caller (validation middleware) is responsible for checking values.
 */
const updateTransaction = (existingTransaction, updates) => {
  const nextTransaction = { ...existingTransaction };

  if (updates.type !== undefined) {
    nextTransaction.type = updates.type;
  }

  if (updates.amount !== undefined) {
    nextTransaction.amount = roundMoney(updates.amount);
  }

  if (updates.category !== undefined) {
    nextTransaction.category = updates.category.trim();
  }

  if (updates.description !== undefined) {
    nextTransaction.description = updates.description.trim();
  }

  if (updates.date !== undefined) {
    nextTransaction.date = updates.date;
  }

  nextTransaction.updatedAt = new Date().toISOString();

  return nextTransaction;
};

module.exports = {
  createTransaction,
  updateTransaction,
};
