const { test } = require("node:test");
const assert = require("node:assert/strict");

const {
  api,
  authHeader,
  registerAndLogin,
  addTransaction,
  addBudget,
} = require("./helpers/app");

test("GET /insights requires authentication", async () => {
  const response = await api.get("/insights");

  assert.equal(response.status, 401);
  assert.equal(response.body.success, false);
});

test("GET /insights validates the month and rejects unsupported query parameters", async () => {
  const { token } = await registerAndLogin();

  const invalidMonth = await api
    .get("/insights")
    .query({ month: "2026-13" })
    .set(authHeader(token));

  const unsupportedField = await api
    .get("/insights")
    .query({ startDate: "2026-01-01" })
    .set(authHeader(token));

  assert.equal(invalidMonth.status, 400);
  assert.ok(
    invalidMonth.body.errors.some((error) => error.field === "month"),
  );
  assert.equal(unsupportedField.status, 400);
  assert.ok(
    unsupportedField.body.errors.some((error) => error.field === "startDate"),
  );
});

test("GET /insights defaults to the current month", async () => {
  const { token } = await registerAndLogin();
  const currentMonth = new Date().toISOString().slice(0, 7);

  const response = await api.get("/insights").set(authHeader(token));

  assert.equal(response.status, 200);
  assert.equal(response.body.data.referenceMonth, currentMonth);
  assert.equal(response.body.data.analysisWindow.to, currentMonth);
});

test("GET /insights returns a no-data tip for a user with no transactions", async () => {
  const { token } = await registerAndLogin();

  const response = await api
    .get("/insights")
    .query({ month: "2026-03" })
    .set(authHeader(token));

  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);

  const insights = response.body.data;
  assert.equal(insights.referenceMonth, "2026-03");
  assert.deepEqual(insights.analysisWindow, {
    from: "2026-01",
    to: "2026-03",
    months: 3,
    activeMonths: 0,
  });
  assert.deepEqual(insights.totals, {
    income: 0,
    expenses: 0,
    savings: 0,
    savingsRate: null,
  });
  assert.deepEqual(insights.topCategories, []);
  assert.deepEqual(insights.suggestedBudgets, []);
  assert.equal(insights.tips.length, 1);
  assert.equal(insights.tips[0].id, "no-data");
});

test("GET /insights calculates totals, tips, and suggested budgets from recent spending", async () => {
  const { token } = await registerAndLogin();

  const transactions = [
    { type: "income", amount: 3000, category: "Salary", date: "2026-01-01" },
    { type: "income", amount: 3000, category: "Salary", date: "2026-02-01" },
    { type: "income", amount: 3000, category: "Salary", date: "2026-03-01" },
    { type: "expense", amount: 1000, category: "Food", date: "2026-01-10" },
    { type: "expense", amount: 1200, category: "Food", date: "2026-02-10" },
    { type: "expense", amount: 800, category: "Food", date: "2026-03-10" },
    { type: "expense", amount: 1000, category: "Rent", date: "2026-01-05" },
    { type: "expense", amount: 1000, category: "Rent", date: "2026-02-05" },
    { type: "expense", amount: 1000, category: "Rent", date: "2026-03-05" },
    { type: "expense", amount: 300, category: "Transport", date: "2026-03-15" },
  ];

  for (const transaction of transactions) {
    const created = await addTransaction(token, transaction);
    assert.equal(created.status, 201);
  }

  const foodBudget = await addBudget(token, {
    category: "Food",
    amount: 900,
    month: "2026-03",
  });
  const rentBudget = await addBudget(token, {
    category: "Rent",
    amount: 900,
    month: "2026-03",
  });

  assert.equal(foodBudget.status, 201);
  assert.equal(rentBudget.status, 201);

  const response = await api
    .get("/insights")
    .query({ month: "2026-03" })
    .set(authHeader(token));

  assert.equal(response.status, 200);

  const insights = response.body.data;
  assert.deepEqual(insights.analysisWindow, {
    from: "2026-01",
    to: "2026-03",
    months: 3,
    activeMonths: 3,
  });
  assert.deepEqual(insights.totals, {
    income: 9000,
    expenses: 6300,
    savings: 2700,
    savingsRate: 30,
  });

  assert.equal(insights.topCategories.length, 3);

  const food = insights.topCategories[0];
  assert.equal(food.category, "Food");
  assert.equal(food.total, 3000);
  assert.equal(food.monthlyAverage, 1000);
  assert.equal(food.percentage, 47.62);
  assert.equal(food.hasBudgetForReferenceMonth, true);

  const transport = insights.topCategories.find(
    (item) => item.category === "Transport",
  );
  assert.equal(transport.total, 300);
  assert.equal(transport.monthlyAverage, 100);
  assert.equal(transport.percentage, 4.76);
  assert.equal(transport.hasBudgetForReferenceMonth, false);

  assert.deepEqual(insights.suggestedBudgets, [
    {
      category: "Transport",
      monthlyAverage: 100,
      suggestedMonthlyBudget: 90,
      potentialMonthlySavings: 10,
      basedOnMonths: 3,
      reason:
        "Average Transport spending was 100 per active month. A 10% reduction would save about 10 per month.",
    },
  ]);

  const tipIds = insights.tips.map((tip) => tip.id);
  assert.ok(tipIds.includes("positive-savings"));
  assert.ok(tipIds.includes("top-category"));
  assert.ok(tipIds.includes("budget-warning:food"));
  assert.ok(tipIds.includes("budget-over:rent"));
});

test("GET /insights warns when expenses exceed income", async () => {
  const { token } = await registerAndLogin();

  const income = await addTransaction(token, {
    type: "income",
    amount: 1000,
    category: "Salary",
    date: "2026-05-01",
  });
  const expense = await addTransaction(token, {
    type: "expense",
    amount: 1500,
    category: "Food",
    date: "2026-05-10",
  });

  assert.equal(income.status, 201);
  assert.equal(expense.status, 201);

  const response = await api
    .get("/insights")
    .query({ month: "2026-05" })
    .set(authHeader(token));

  assert.equal(response.status, 200);

  const insights = response.body.data;
  assert.equal(insights.analysisWindow.activeMonths, 1);
  assert.deepEqual(insights.totals, {
    income: 1000,
    expenses: 1500,
    savings: -500,
    savingsRate: -50,
  });

  assert.equal(insights.topCategories[0].category, "Food");
  assert.equal(insights.topCategories[0].monthlyAverage, 1500);
  assert.deepEqual(insights.suggestedBudgets, [
    {
      category: "Food",
      monthlyAverage: 1500,
      suggestedMonthlyBudget: 1350,
      potentialMonthlySavings: 150,
      basedOnMonths: 1,
      reason:
        "Average Food spending was 1500 per active month. A 10% reduction would save about 150 per month.",
    },
  ]);

  const tipIds = insights.tips.map((tip) => tip.id);
  assert.ok(tipIds.includes("overspending"));
  assert.ok(tipIds.includes("top-category"));
  assert.ok(tipIds.includes("no-budgets"));
});

test("GET /insights only uses the authenticated user's transactions and budgets", async () => {
  const owner = await registerAndLogin();
  const intruder = await registerAndLogin();

  const transaction = await addTransaction(owner.token, {
    type: "expense",
    amount: 500,
    category: "Food",
    date: "2026-03-10",
  });
  assert.equal(transaction.status, 201);

  await addBudget(owner.token, {
    category: "Food",
    amount: 400,
    month: "2026-03",
  });

  const response = await api
    .get("/insights")
    .query({ month: "2026-03" })
    .set(authHeader(intruder.token));

  assert.equal(response.status, 200);
  assert.equal(response.body.data.analysisWindow.activeMonths, 0);
  assert.deepEqual(response.body.data.totals, {
    income: 0,
    expenses: 0,
    savings: 0,
    savingsRate: null,
  });
  assert.deepEqual(response.body.data.suggestedBudgets, []);
  assert.equal(response.body.data.tips[0].id, "no-data");
});
