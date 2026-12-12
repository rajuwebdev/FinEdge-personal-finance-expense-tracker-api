const express = require("express");

const transactionController = require("../controllers/transaction.controller");
const authenticate = require("../middleware/auth.middleware");
const {
  validateCreateTransaction,
  validateUpdateTransaction,
  validateTransactionQuery,
} = require("../middleware/validateTransaction.middleware");

const router = express.Router();

// Every transaction endpoint requires a valid Bearer token.
router.use(authenticate);

// List transactions with optional filters
router.get(
  "/",
  validateTransactionQuery,
  transactionController.getTransactions,
);

// Create a transaction
router.post(
  "/",
  validateCreateTransaction,
  transactionController.createTransaction,
);

// Get one transaction
router.get("/:id", transactionController.getTransactionById);

// Partially update a transaction
router.patch(
  "/:id",
  validateUpdateTransaction,
  transactionController.updateTransaction,
);

// Delete a transaction
router.delete("/:id", transactionController.deleteTransaction);

module.exports = router;
