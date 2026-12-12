const { test } = require("node:test");
const assert = require("node:assert/strict");

const {
  api,
  authHeader,
  registerAndLogin,
  addTransaction,
} = require("./helpers/app");

const createSummaryScenario = async () => {
  const { user, token } = await registerAndLogin();

  const transactions = [
    {
      type: "income",
      amount: 5000,
      category: "Salary",
      description: "January salary",
      date: "2026-01-01",
    },
    {
      type: "expense",
      amount: 1200,
      category: "Food",
      description: "Groceries",
      date: "2026-01-05",
    },
    {
      type: "expense",
      amount: 300,
      category: "food",
      description: "Restaurant",
      date: "2026-01-20",
    },
    {
      type: "expense",
      amount: 800,
      category: "Rent",
      description: "February rent",
      date: "2026-02-02",
    },
  ];

  for (const transaction of transactions) {
    const response = await addTransaction(token, transaction);
    assert.equal(response.status, 201);
  }

  return { user, token };
};

test("GET /summary requires authentication", async () => {
  const response = await api.get("/summary");

  assert.equal(response.status, 401);
  assert.equal(response.body.success, false);
});

test("GET /summary calculates totals, category breakdown, and monthly trends", async () => {
  const { token } = await createSummaryScenario();

  const response = await api.get("/summary").set(authHeader(token));

  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);

  const summary = response.body.data;
  assert.equal(summary.totalIncome, 5000);
  assert.equal(summary.totalExpenses, 2300);
  assert.equal(summary.currentBalance, 2700);
  assert.equal(summary.transactionCount, 4);
  assert.ok(summary.generatedAt);

  assert.equal(summary.categoryBreakdown.length, 2);

  const food = summary.categoryBreakdown.find(
    (item) => item.category.toLowerCase() === "food",
  );
  const rent = summary.categoryBreakdown.find(
    (item) => item.category === "Rent",
  );

  assert.equal(food.total, 1500);
  assert.ok(Math.abs(food.percentage - 65.22) < 0.01);
  assert.equal(rent.total, 800);
  assert.ok(Math.abs(rent.percentage - 34.78) < 0.01);

  assert.equal(summary.monthlySummary.length, 2);
  assert.deepEqual(summary.monthlySummary[0], {
    month: "2026-01",
    income: 5000,
    expenses: 1500,
    balance: 3500,
    transactionCount: 3,
  });
  assert.deepEqual(summary.monthlySummary[1], {
    month: "2026-02",
    income: 0,
    expenses: 800,
    balance: -800,
    transactionCount: 1,
  });
});

test("GET /summary rejects unsupported query parameters", async () => {
  const { token } = await registerAndLogin();

  const response = await api
    .get("/summary")
    .query({ startDate: "2026-01-01" })
    .set(authHeader(token));

  assert.equal(response.status, 400);
  assert.ok(
    response.body.errors.some((error) => error.field === "startDate"),
  );
});

test("GET /summary returns empty totals for a user with no transactions", async () => {
  const { token } = await registerAndLogin();

  const response = await api.get("/summary").set(authHeader(token));

  assert.equal(response.status, 200);
  assert.equal(response.body.data.totalIncome, 0);
  assert.equal(response.body.data.totalExpenses, 0);
  assert.equal(response.body.data.currentBalance, 0);
  assert.equal(response.body.data.transactionCount, 0);
  assert.deepEqual(response.body.data.categoryBreakdown, []);
  assert.deepEqual(response.body.data.monthlySummary, []);
});

test("summary responses are cached and invalidated after transaction changes", async () => {
  const { token } = await registerAndLogin();

  const income = await addTransaction(token, {
    type: "income",
    amount: 1000,
    category: "Salary",
    date: "2026-06-01",
  });

  const firstResponse = await api.get("/summary").set(authHeader(token));
  const secondResponse = await api.get("/summary").set(authHeader(token));

  assert.equal(firstResponse.status, 200);
  assert.equal(firstResponse.headers["x-summary-cache"], "MISS");
  assert.equal(secondResponse.headers["x-summary-cache"], "HIT");
  assert.deepEqual(firstResponse.body.data, secondResponse.body.data);

  const expense = await addTransaction(token, {
    type: "expense",
    amount: 250,
    category: "Food",
    date: "2026-06-02",
  });

  const afterCreate = await api.get("/summary").set(authHeader(token));

  assert.equal(afterCreate.headers["x-summary-cache"], "MISS");
  assert.equal(afterCreate.body.data.totalIncome, 1000);
  assert.equal(afterCreate.body.data.totalExpenses, 250);
  assert.equal(afterCreate.body.data.currentBalance, 750);

  const updated = await api
    .patch(`/transactions/${expense.body.data.id}`)
    .set(authHeader(token))
    .send({ amount: 300 });
  assert.equal(updated.status, 200);

  const afterUpdate = await api.get("/summary").set(authHeader(token));

  assert.equal(afterUpdate.headers["x-summary-cache"], "MISS");
  assert.equal(afterUpdate.body.data.totalExpenses, 300);
  assert.equal(afterUpdate.body.data.currentBalance, 700);

  const deleted = await api
    .delete(`/transactions/${income.body.data.id}`)
    .set(authHeader(token));
  assert.equal(deleted.status, 200);

  const afterDelete = await api.get("/summary").set(authHeader(token));

  assert.equal(afterDelete.headers["x-summary-cache"], "MISS");
  assert.equal(afterDelete.body.data.totalIncome, 0);
  assert.equal(afterDelete.body.data.totalExpenses, 300);
  assert.equal(afterDelete.body.data.currentBalance, -300);
});

test("summary CORS responses expose the cache header to browsers", async () => {
  const { token } = await registerAndLogin();

  const response = await api
    .get("/summary")
    .set(authHeader(token))
    .set("Origin", "http://localhost:5173");

  assert.equal(response.status, 200);
  assert.match(
    response.headers["access-control-expose-headers"],
    /X-Summary-Cache/i,
  );
});

test("one user's summary does not include another user's transactions", async () => {
  const firstUser = await registerAndLogin();
  const secondUser = await registerAndLogin();

  await addTransaction(firstUser.token, {
    type: "income",
    amount: 900,
    category: "Salary",
  });

  const firstSummary = await api
    .get("/summary")
    .set(authHeader(firstUser.token));
  const secondSummary = await api
    .get("/summary")
    .set(authHeader(secondUser.token));

  assert.equal(firstSummary.body.data.totalIncome, 900);
  assert.equal(secondSummary.body.data.totalIncome, 0);
});
