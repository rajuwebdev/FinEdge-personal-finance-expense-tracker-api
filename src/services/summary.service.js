const env = require("../config/env");
const cache = require("../utils/cache");
const { summaryCacheKey } = require("../utils/summaryCache");
const { roundMoney } = require("../utils/validators");
const transactionService = require("./transaction.service");

/**
 * Build totals, category spending, and monthly trends from transactions.
 * This function is pure (no file/network access), which makes it easy to
 * understand and test.
 */
const buildSummary = (transactions) => {
  let totalIncome = 0;
  let totalExpenses = 0;

  const categoryTotals = new Map();
  const monthlyTotals = new Map();

  for (const transaction of transactions) {
    const amount = Number(transaction.amount) || 0;
    const month = String(transaction.date).slice(0, 7);

    if (!monthlyTotals.has(month)) {
      monthlyTotals.set(month, {
        month,
        income: 0,
        expenses: 0,
        transactionCount: 0,
      });
    }

    const monthly = monthlyTotals.get(month);
    monthly.transactionCount += 1;

    if (transaction.type === "income") {
      totalIncome += amount;
      monthly.income += amount;
    } else {
      totalExpenses += amount;
      monthly.expenses += amount;

      // Group categories case-insensitively while keeping a readable label.
      const categoryKey = String(transaction.category || "Uncategorized").toLowerCase();
      const existingCategory = categoryTotals.get(categoryKey);

      if (existingCategory) {
        existingCategory.total += amount;
      } else {
        categoryTotals.set(categoryKey, {
          category: transaction.category || "Uncategorized",
          total: amount,
        });
      }
    }
  }

  const categoryBreakdown = [...categoryTotals.values()]
    .map((item) => ({
      category: item.category,
      total: roundMoney(item.total),
      percentage:
        totalExpenses > 0
          ? roundMoney((item.total / totalExpenses) * 100)
          : 0,
    }))
    .sort((a, b) => b.total - a.total || a.category.localeCompare(b.category));

  const monthlySummary = [...monthlyTotals.values()]
    .map((item) => ({
      month: item.month,
      income: roundMoney(item.income),
      expenses: roundMoney(item.expenses),
      balance: roundMoney(item.income - item.expenses),
      transactionCount: item.transactionCount,
    }))
    .sort((a, b) => a.month.localeCompare(b.month));

  return {
    totalIncome: roundMoney(totalIncome),
    totalExpenses: roundMoney(totalExpenses),
    currentBalance: roundMoney(totalIncome - totalExpenses),
    transactionCount: transactions.length,
    categoryBreakdown,
    monthlySummary,
    generatedAt: new Date().toISOString(),
  };
};

/**
 * Return a summary from the TTL cache when possible, otherwise calculate it.
 * The cacheHit flag lets the controller expose an X-Summary-Cache header.
 */
const getSummary = async (userId) => {
  const key = summaryCacheKey(userId);
  const cachedSummary = cache.get(key);

  if (cachedSummary) {
    return {
      summary: cachedSummary,
      cacheHit: true,
    };
  }

  const transactions = await transactionService.getTransactions(userId);
  const summary = buildSummary(transactions);

  cache.set(key, summary, env.summaryCacheTtlMs);

  return {
    summary,
    cacheHit: false,
  };
};

module.exports = {
  buildSummary,
  getSummary,
};
