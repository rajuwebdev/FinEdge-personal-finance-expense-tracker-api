const { test } = require("node:test");
const assert = require("node:assert/strict");

const {
  api,
  authHeader,
  registerAndLogin,
  addTransaction,
  addBudget,
} = require("./helpers/app");

test("budget endpoints require authentication", async () => {
  const listResponse = await api.get("/budgets");
  const createResponse = await api.post("/budgets").send({
    category: "Food",
    amount: 1000,
  });

  assert.equal(listResponse.status, 401);
  assert.equal(createResponse.status, 401);
});

test("POST /budgets creates a budget with spending fields", async () => {
  const { user, token } = await registerAndLogin();

  const response = await addBudget(token, {
    category: "  Food  ",
    amount: 1000,
    month: "2026-03",
  });

  assert.equal(response.status, 201);
  assert.equal(response.body.success, true);
  assert.equal(response.body.message, "Budget created successfully");
  assert.equal(response.body.data.userId, user.id);
  assert.equal(response.body.data.category, "Food");
  assert.equal(response.body.data.amount, 1000);
  assert.equal(response.body.data.month, "2026-03");
  assert.equal(response.body.data.spent, 0);
  assert.equal(response.body.data.remaining, 1000);
  assert.equal(response.body.data.percentUsed, 0);
  assert.equal(response.body.data.status, "on_track");
});

test("POST /budgets defaults the month to the current month", async () => {
  const { token } = await registerAndLogin();

  const response = await api
    .post("/budgets")
    .set(authHeader(token))
    .send({ category: "Transport", amount: 500 });

  const currentMonth = new Date().toISOString().slice(0, 7);

  assert.equal(response.status, 201);
  assert.equal(response.body.data.month, currentMonth);
});

test("POST /budgets validates input and prevents duplicates", async () => {
  const { token } = await registerAndLogin();

  const missing = await api
    .post("/budgets")
    .set(authHeader(token))
    .send({});
  assert.equal(missing.status, 400);
  const fields = missing.body.errors.map((error) => error.field);
  assert.ok(fields.includes("category"));
  assert.ok(fields.includes("amount"));

  const invalid = await api
    .post("/budgets")
    .set(authHeader(token))
    .send({ category: "Food", amount: -5, month: "2026-13" });
  assert.equal(invalid.status, 400);

  const amountThatRoundsToZero = await api
    .post("/budgets")
    .set(authHeader(token))
    .send({ category: "Food", amount: 0.001, month: "2026-03" });
  assert.equal(amountThatRoundsToZero.status, 400);

  const amountThatOverflows = await api
    .post("/budgets")
    .set(authHeader(token))
    .send({ category: "Food", amount: 1e308, month: "2026-03" });
  assert.equal(amountThatOverflows.status, 400);
  assert.ok(
    amountThatOverflows.body.errors.some(
      (error) => error.message === "Amount is too large",
    ),
  );

  const unknownField = await api
    .post("/budgets")
    .set(authHeader(token))
    .send({ category: "Food", amount: 100, userId: "someone" });
  assert.equal(unknownField.status, 400);

  const first = await addBudget(token, {
    category: "Food",
    amount: 1000,
    month: "2026-03",
  });
  const duplicate = await addBudget(token, {
    category: "food",
    amount: 500,
    month: "2026-03",
  });

  assert.equal(first.status, 201);
  assert.equal(duplicate.status, 409);
  assert.match(duplicate.body.message, /already exists/i);
});

test("GET /budgets tracks spending by category, month, and expense type", async () => {
  const { token } = await registerAndLogin();

  await addBudget(token, {
    category: "Food",
    amount: 1000,
    month: "2026-03",
  });

  await addTransaction(token, {
    type: "expense",
    amount: 400,
    category: "Food",
    date: "2026-03-05",
  });
  await addTransaction(token, {
    type: "income",
    amount: 500,
    category: "Food",
    date: "2026-03-06",
  });
  await addTransaction(token, {
    type: "expense",
    amount: 100,
    category: "Food",
    date: "2026-04-01",
  });
  await addTransaction(token, {
    type: "expense",
    amount: 200,
    category: "Transport",
    date: "2026-03-10",
  });

  const response = await api
    .get("/budgets")
    .query({ month: "2026-03" })
    .set(authHeader(token));

  assert.equal(response.status, 200);
  assert.equal(response.body.count, 1);
  assert.equal(response.body.data[0].spent, 400);
  assert.equal(response.body.data[0].remaining, 600);
  assert.equal(response.body.data[0].percentUsed, 40);
  assert.equal(response.body.data[0].status, "on_track");
  assert.deepEqual(response.body.summary, {
    totalBudgeted: 1000,
    totalSpent: 400,
    remaining: 600,
  });
});

test("PATCH /budgets/:id updates a budget and recalculates status", async () => {
  const { token } = await registerAndLogin();

  const created = await addBudget(token, {
    category: "Food",
    amount: 1000,
    month: "2026-03",
  });
  const budgetId = created.body.data.id;

  await addTransaction(token, {
    type: "expense",
    amount: 400,
    category: "Food",
    date: "2026-03-05",
  });

  const response = await api
    .patch(`/budgets/${budgetId}`)
    .set(authHeader(token))
    .send({ amount: 300 });

  assert.equal(response.status, 200);
  assert.equal(response.body.message, "Budget updated successfully");
  assert.equal(response.body.data.amount, 300);
  assert.equal(response.body.data.spent, 400);
  assert.equal(response.body.data.remaining, -100);
  assert.equal(response.body.data.percentUsed, 133.33);
  assert.equal(response.body.data.status, "over_budget");

  const warningUpdate = await api
    .patch(`/budgets/${budgetId}`)
    .set(authHeader(token))
    .send({ amount: 500 });
  assert.equal(warningUpdate.body.data.percentUsed, 80);
  assert.equal(warningUpdate.body.data.status, "warning");

  const emptyUpdate = await api
    .patch(`/budgets/${budgetId}`)
    .set(authHeader(token))
    .send({});
  assert.equal(emptyUpdate.status, 400);

  const invalidUpdate = await api
    .patch(`/budgets/${budgetId}`)
    .set(authHeader(token))
    .send({ amount: 0 });
  assert.equal(invalidUpdate.status, 400);
});

test("PATCH /budgets/:id prevents duplicate category and month combinations", async () => {
  const { token } = await registerAndLogin();

  const food = await addBudget(token, {
    category: "Food",
    amount: 1000,
    month: "2026-03",
  });
  const rent = await addBudget(token, {
    category: "Rent",
    amount: 800,
    month: "2026-03",
  });

  assert.equal(food.status, 201);
  assert.equal(rent.status, 201);

  const duplicateCategory = await api
    .patch(`/budgets/${rent.body.data.id}`)
    .set(authHeader(token))
    .send({ category: "food" });
  assert.equal(duplicateCategory.status, 409);

  const duplicateMonth = await api
    .patch(`/budgets/${rent.body.data.id}`)
    .set(authHeader(token))
    .send({ category: "Food", month: "2026-03" });
  assert.equal(duplicateMonth.status, 409);

  const validChange = await api
    .patch(`/budgets/${rent.body.data.id}`)
    .set(authHeader(token))
    .send({ category: "Housing", month: "2026-04" });
  assert.equal(validChange.status, 200);
  assert.equal(validChange.body.data.category, "Housing");
  assert.equal(validChange.body.data.month, "2026-04");
});

test("users cannot list or update another user's budgets", async () => {
  const owner = await registerAndLogin();
  const intruder = await registerAndLogin();

  const ownerBudget = await addBudget(owner.token, {
    category: "Food",
    amount: 1000,
    month: "2026-03",
  });

  const intruderList = await api
    .get("/budgets")
    .set(authHeader(intruder.token));
  const intruderUpdate = await api
    .patch(`/budgets/${ownerBudget.body.data.id}`)
    .set(authHeader(intruder.token))
    .send({ amount: 1 });

  assert.equal(intruderList.status, 200);
  assert.equal(intruderList.body.count, 0);
  assert.equal(intruderUpdate.status, 404);

  const ownBudget = await addBudget(intruder.token, {
    category: "Food",
    amount: 1000,
    month: "2026-03",
  });
  assert.equal(ownBudget.status, 201);
});

test("GET /budgets validates the month filter", async () => {
  const { token } = await registerAndLogin();

  const invalidMonth = await api
    .get("/budgets")
    .query({ month: "March-2026" })
    .set(authHeader(token));
  const unknownParameter = await api
    .get("/budgets")
    .query({ category: "Food" })
    .set(authHeader(token));

  assert.equal(invalidMonth.status, 400);
  assert.equal(unknownParameter.status, 400);
});
