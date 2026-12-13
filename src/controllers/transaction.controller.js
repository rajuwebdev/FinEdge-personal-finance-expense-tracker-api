const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const transactionService = require("../services/transaction.service");

const createTransaction = asyncHandler(async (req, res) => {
  const { userId, ...transactionData } = req.body;
  const requestedUserId = typeof userId === "string" ? userId.trim() : userId;

  // The token decides who owns the transaction. If a client sends a userId,
  // it must match the authenticated user; we never trust it on its own.
  if (requestedUserId && requestedUserId !== req.user.id) {
    throw ApiError.forbidden(
      "You can only create transactions for your own account",
    );
  }

  const transaction = await transactionService.addTransaction(
    req.user.id,
    transactionData,
  );

  res.status(201).json({
    success: true,
    message: "Transaction created successfully",
    data: transaction,
  });
});

const getTransactions = asyncHandler(async (req, res) => {
  const { userId, ...filters } = req.query;
  const requestedUserId = typeof userId === "string" ? userId.trim() : userId;

  // Kept for clients that explicitly send ?userId=... . It is still safe
  // because the value must match the authenticated user.
  if (requestedUserId && requestedUserId !== req.user.id) {
    throw ApiError.forbidden(
      "You can only view your own transactions",
    );
  }

  const transactions = await transactionService.getTransactions(
    req.user.id,
    filters,
  );

  res.status(200).json({
    success: true,
    count: transactions.length,
    data: transactions,
  });
});

const getTransactionById = asyncHandler(async (req, res) => {
  const transaction = await transactionService.getTransactionById(
    req.params.id,
    req.user.id,
  );

  res.status(200).json({
    success: true,
    data: transaction,
  });
});

const updateTransaction = asyncHandler(async (req, res) => {
  const transaction = await transactionService.updateTransaction(
    req.params.id,
    req.user.id,
    req.body,
  );

  res.status(200).json({
    success: true,
    message: "Transaction updated successfully",
    data: transaction,
  });
});

const deleteTransaction = asyncHandler(async (req, res) => {
  const transaction = await transactionService.deleteTransaction(
    req.params.id,
    req.user.id,
  );

  res.status(200).json({
    success: true,
    message: "Transaction deleted successfully",
    data: transaction,
  });
});

module.exports = {
  createTransaction,
  getTransactions,
  getTransactionById,
  updateTransaction,
  deleteTransaction,
};
