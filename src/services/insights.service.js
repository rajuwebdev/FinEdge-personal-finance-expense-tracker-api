const { currentMonthString, roundMoney } = require("../utils/validators");
const budgetService = require("./budget.service");
const summaryService = require("./summary.service");
const transactionService = require("./transaction.service");

const ANALYSIS_MONTHS = 3;
const SAVINGS_RATE_TARGET = 20;
const BUDGET_REDUCTION_RATE = 0.1;
const TOP_CATEGORY_LIMIT = 5;
const SUGGESTED_BUDGET_LIMIT = 3;

const monthIndex = (month) => {
  const [year, monthNumber] = month.split("-").map(Number);
  return year * 12 + (monthNumber - 1);
};

const monthFromIndex = (index) => {
  const year = Math.floor(index / 12);
  const monthNumber = (index % 12) + 1;
  return `${year}-${String(monthNumber).padStart(2, "0")}`;
};

const buildAnalysisWindow = (referenceMonth) => {
  const endIndex = monthIndex(referenceMonth);

  return {
    from: monthFromIndex(endIndex - (ANALYSIS_MONTHS - 1)),
    to: referenceMonth,
    months: ANALYSIS_MONTHS,
  };
};

const normalizeCategory = (value) => {
  return String(value || "").trim().toLowerCase();
};

const buildNoDataInsights = (referenceMonth, analysisWindow) => {
  return {
    referenceMonth,
    analysisWindow: {
      ...analysisWindow,
      activeMonths: 0,
    },
    totals: {
      income: 0,
      expenses: 0,
      savings: 0,
      savingsRate: null,
    },
    topCategories: [],
    tips: [
      {
        id: "no-data",
        severity: "info",
        title: "Not enough data yet",
        message:
          "Add income and expense transactions to receive personalized saving tips and budget suggestions.",
      },
    ],
    suggestedBudgets: [],
    generatedAt: new Date().toISOString(),
  };
};

const buildSuggestedBudgets = (
  categoryBreakdown,
  existingBudgetCategories,
  activeMonths,
) => {
  return categoryBreakdown
    .filter(
      (item) => !existingBudgetCategories.has(normalizeCategory(item.category)),
    )
    .slice(0, SUGGESTED_BUDGET_LIMIT)
    .map((item) => {
      const monthlyAverage = roundMoney(item.total / activeMonths);

      if (monthlyAverage < 0.01) {
        return null;
      }

      const suggestedMonthlyBudget = Math.max(
        0.01,
        roundMoney(monthlyAverage * (1 - BUDGET_REDUCTION_RATE)),
      );
      const potentialMonthlySavings = Math.max(
        0,
        roundMoney(monthlyAverage - suggestedMonthlyBudget),
      );

      return {
        category: item.category,
        monthlyAverage,
        suggestedMonthlyBudget,
        potentialMonthlySavings,
        basedOnMonths: activeMonths,
        reason: `Average ${item.category} spending was ${monthlyAverage} per active month. A 10% reduction would save about ${potentialMonthlySavings} per month.`,
      };
    })
    .filter(Boolean);
};

const buildTips = ({
  totals,
  topCategories,
  budgets,
  suggestedBudgets,
  referenceMonth,
  activeMonths,
}) => {
  const tips = [];
  const { savingsRate } = totals;

  if (totals.expenses > totals.income) {
    tips.push({
      id: "overspending",
      severity: "warning",
      title: "Spending exceeds income",
      message: `Expenses exceeded income by ${roundMoney(totals.expenses - totals.income)} over the last ${activeMonths} active month(s). Review your largest categories and set budget limits.`,
    });
  } else if (savingsRate !== null && savingsRate < SAVINGS_RATE_TARGET) {
    tips.push({
      id: "low-savings",
      severity: "warning",
      title: "Savings rate below target",
      message: `You saved ${savingsRate}% of income over the last ${activeMonths} active month(s). Aim for at least ${SAVINGS_RATE_TARGET}%.`,
    });
  } else if (savingsRate !== null) {
    tips.push({
      id: "positive-savings",
      severity: "success",
      title: "Savings rate on target",
      message: `You saved ${savingsRate}% of income over the last ${activeMonths} active month(s). Keep it up.`,
    });
  }

  if (topCategories.length > 0) {
    const top = topCategories[0];

    tips.push({
      id: "top-category",
      severity: "info",
      title: `${top.category} is your largest expense category`,
      message: `${top.category} accounts for ${top.percentage}% of spending (${top.total}) and averages ${top.monthlyAverage} per month.`,
    });
  }

  const budgetsNeedingAttention = budgets
    .filter(
      (budget) =>
        budget.status === "warning" || budget.status === "over_budget",
    )
    .sort((a, b) => b.percentUsed - a.percentUsed);

  for (const budget of budgetsNeedingAttention) {
    if (budget.status === "over_budget") {
      tips.push({
        id: `budget-over:${normalizeCategory(budget.category)}`,
        severity: "warning",
        title: `${budget.category} budget exceeded`,
        message: `You exceeded your ${budget.category} budget for ${referenceMonth} by ${roundMoney(Math.abs(budget.remaining))}. You spent ${budget.spent} of ${budget.amount} (${budget.percentUsed}%).`,
      });
    } else {
      tips.push({
        id: `budget-warning:${normalizeCategory(budget.category)}`,
        severity: "warning",
        title: `${budget.category} budget nearly used`,
        message: `You have used ${budget.percentUsed}% of your ${budget.category} budget for ${referenceMonth}. ${budget.remaining} remains.`,
      });
    }
  }

  if (budgets.length === 0 && suggestedBudgets.length > 0) {
    tips.push({
      id: "no-budgets",
      severity: "info",
      title: `No budgets set for ${referenceMonth}`,
      message:
        "Start with one of the suggested budgets below. They are based on your recent category spending.",
    });
  }

  return tips;
};

/**
 * Build deterministic saving tips and budget suggestions from the user's
 * transactions in a three-month window ending at the reference month.
 */
const getInsights = async (userId, { month } = {}) => {
  const referenceMonth = month || currentMonthString();
  const analysisWindow = buildAnalysisWindow(referenceMonth);

  const transactions = await transactionService.getTransactions(userId);
  const windowTransactions = transactions.filter((transaction) => {
    const transactionMonth = String(transaction.date).slice(0, 7);
    return (
      transactionMonth >= analysisWindow.from &&
      transactionMonth <= analysisWindow.to
    );
  });

  if (windowTransactions.length === 0) {
    return buildNoDataInsights(referenceMonth, analysisWindow);
  }

  const summary = summaryService.buildSummary(windowTransactions);
  const activeMonths = new Set(
    windowTransactions.map((transaction) =>
      String(transaction.date).slice(0, 7),
    ),
  ).size;
  const activeMonthDivisor = Math.max(activeMonths, 1);
  const savings = roundMoney(summary.totalIncome - summary.totalExpenses);
  const savingsRate =
    summary.totalIncome > 0
      ? roundMoney((savings / summary.totalIncome) * 100)
      : null;

  const { budgets } = await budgetService.getBudgets(userId, {
    month: referenceMonth,
  });
  const existingBudgetCategories = new Set(
    budgets.map((budget) => normalizeCategory(budget.category)),
  );

  const topCategories = summary.categoryBreakdown
    .slice(0, TOP_CATEGORY_LIMIT)
    .map((item) => ({
      category: item.category,
      total: item.total,
      monthlyAverage: roundMoney(item.total / activeMonthDivisor),
      percentage: item.percentage,
      hasBudgetForReferenceMonth: existingBudgetCategories.has(
        normalizeCategory(item.category),
      ),
    }));

  const suggestedBudgets = buildSuggestedBudgets(
    summary.categoryBreakdown,
    existingBudgetCategories,
    activeMonthDivisor,
  );

  const totals = {
    income: summary.totalIncome,
    expenses: summary.totalExpenses,
    savings,
    savingsRate,
  };

  const tips = buildTips({
    totals,
    topCategories,
    budgets,
    suggestedBudgets,
    referenceMonth,
    activeMonths,
  });

  return {
    referenceMonth,
    analysisWindow: {
      ...analysisWindow,
      activeMonths,
    },
    totals,
    topCategories,
    tips,
    suggestedBudgets,
    generatedAt: new Date().toISOString(),
  };
};

module.exports = {
  getInsights,
};
