const path = require("path");

const env = require("../config/env");
const ApiError = require("../utils/ApiError");
const cache = require("../utils/cache");
const fileStore = require("../utils/fileStore");
const {
  createTransaction,
  updateTransaction: applyTransactionUpdates,
} = require("../models/transaction.model");

const TRANSACTIONS_FILE = path.join(env.dataDir, "transactions.json");
const SUMMARY_CACHE_PREFIX = (userId) => `summary:${userId}`;

/**
 * Summary responses are cached. Any change to a user's transactions must
 * invalidate that user's cached summaries so the next request recalculates.
 */
const invalidateSummaryCache = (userId) => {
  cache.deleteByPrefix(SUMMARY_CACHE_PREFIX(userId));
};

const normalizeFilterValue = (value) => {
  return typeof value === "string" ? value.trim() : "";
};

const matchesFilters = (transaction, filters = {}) => {
  const type = normalizeFilterValue(filters.type).toLowerCase();
  const category = normalizeFilterValue(filters.category).toLowerCase();
  const search = normalizeFilterValue(filters.search).toLowerCase();

  if (type && transaction.type !== type) {
    return false;
  }

  if (
    category &&
    String(transaction.category).toLowerCase() !== category
  ) {
    return false;
  }

  if (search) {
    const searchableText =
      `${transaction.description || ""} ${transaction.category || ""}`.toLowerCase();

    if (!searchableText.includes(search)) {
      return false;
    }
  }

  if (filters.date && transaction.date !== filters.date) {
    return false;
  }

  if (filters.month && !String(transaction.date).startsWith(filters.month)) {
    return false;
  }

  if (filters.startDate && transaction.date < filters.startDate) {
    return false;
  }

  if (filters.endDate && transaction.date > filters.endDate) {
    return false;
  }

  return true;
};

const sortNewestFirst = (a, b) => {
  const dateComparison = String(b.date).localeCompare(String(a.date));

  if (dateComparison !== 0) {
    return dateComparison;
  }

  return String(b.createdAt).localeCompare(String(a.createdAt));
};

/**
 * Return one user's transactions, optionally filtered.
 * The userId argument is always the authenticated user's ID. This is the
 * security boundary that prevents users from reading each other's data.
 */
const getTransactions = async (userId, filters = {}) => {
  const allTransactions = await fileStore.readCollection(TRANSACTIONS_FILE);

  return allTransactions
    .filter(
      (transaction) =>
        transaction.userId === userId && matchesFilters(transaction, filters),
    )
    .sort(sortNewestFirst);
};

const getTransactionById = async (id, userId) => {
  const allTransactions = await fileStore.readCollection(TRANSACTIONS_FILE);

  const transaction = allTransactions.find(
    (item) => item.id === id && item.userId === userId,
  );

  if (!transaction) {
    // Returning 404 (instead of 403) avoids revealing whether another user's
    // transaction exists.
    throw ApiError.notFound("Transaction not found");
  }

  return transaction;
};

const addTransaction = async (userId, transactionData) => {
  const newTransaction = await fileStore.updateCollection(
    TRANSACTIONS_FILE,
    (transactions) => {
      const transaction = createTransaction({
        ...transactionData,
        userId,
      });

      transactions.push(transaction);
      return transaction;
    },
  );

  invalidateSummaryCache(userId);

  return newTransaction;
};

const updateTransaction = async (id, userId, updates) => {
  const updatedTransaction = await fileStore.updateCollection(
    TRANSACTIONS_FILE,
    (transactions) => {
      const index = transactions.findIndex(
        (item) => item.id === id && item.userId === userId,
      );

      if (index === -1) {
        throw ApiError.notFound("Transaction not found");
      }

      transactions[index] = applyTransactionUpdates(transactions[index], updates);
      return transactions[index];
    },
  );

  invalidateSummaryCache(userId);

  return updatedTransaction;
};

const deleteTransaction = async (id, userId) => {
  const deletedTransaction = await fileStore.updateCollection(
    TRANSACTIONS_FILE,
    (transactions) => {
      const index = transactions.findIndex(
        (item) => item.id === id && item.userId === userId,
      );

      if (index === -1) {
        throw ApiError.notFound("Transaction not found");
      }

      return transactions.splice(index, 1)[0];
    },
  );

  invalidateSummaryCache(userId);

  return deletedTransaction;
};

module.exports = {
  addTransaction,
  getTransactions,
  getTransactionById,
  updateTransaction,
  deleteTransaction,
};
