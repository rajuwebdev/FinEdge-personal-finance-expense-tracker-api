const { test } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");

const {
  api,
  authHeader,
  registerAndLogin,
  addTransaction,
} = require("./helpers/app");

test("transaction endpoints require a valid Bearer token", async () => {
  const missingToken = await api.get("/transactions");
  const invalidToken = await api
    .get("/transactions")
    .set(authHeader("this-is-not-a-valid-token"));
  const malformedHeader = await api
    .get("/transactions")
    .set("Authorization", "Token this-is-not-a-bearer-token");

  assert.equal(missingToken.status, 401);
  assert.equal(missingToken.body.success, false);
  assert.match(missingToken.body.message, /Authentication required/i);
  assert.equal(invalidToken.status, 401);
  assert.equal(invalidToken.body.message, "Invalid or expired token");
  assert.equal(malformedHeader.status, 401);
});

test("authentication rejects expired tokens and tokens for missing users", async () => {
  const { user } = await registerAndLogin();

  const expiredToken = jwt.sign(
    { userId: user.id },
    process.env.JWT_SECRET,
    { expiresIn: -1 },
  );
  const missingUserToken = jwt.sign(
    { userId: crypto.randomUUID() },
    process.env.JWT_SECRET,
    { expiresIn: "1h" },
  );

  const expired = await api
    .get("/transactions")
    .set(authHeader(expiredToken));
  const missingUser = await api
    .get("/transactions")
    .set(authHeader(missingUserToken));

  assert.equal(expired.status, 401);
  assert.equal(expired.body.message, "Invalid or expired token");
  assert.equal(missingUser.status, 401);
  assert.match(missingUser.body.message, /no longer exists/i);
});

test("POST /transactions creates a transaction for the authenticated user", async () => {
  const { user, token } = await registerAndLogin();

  const response = await api
    .post("/transactions")
    .set(authHeader(token))
    .send({
      userId: user.id,
      type: "expense",
      amount: 99.99,
      category: "  Food  ",
      description: "  Lunch  ",
      date: "2026-04-01",
    });

  assert.equal(response.status, 201);
  assert.equal(response.body.success, true);
  assert.equal(response.body.message, "Transaction created successfully");
  assert.equal(response.body.data.userId, user.id);
  assert.equal(response.body.data.type, "expense");
  assert.equal(response.body.data.amount, 99.99);
  assert.equal(response.body.data.category, "Food");
  assert.equal(response.body.data.description, "Lunch");
  assert.equal(response.body.data.date, "2026-04-01");
  assert.ok(response.body.data.id);
  assert.ok(response.body.data.createdAt);
  assert.ok(response.body.data.updatedAt);
});

test("POST /transactions defaults a missing date to today", async () => {
  const { token } = await registerAndLogin();

  const response = await addTransaction(token, { date: undefined });

  assert.equal(response.status, 201);
  assert.match(response.body.data.date, /^\d{4}-\d{2}-\d{2}$/);
});

test("POST /transactions rejects invalid input", async () => {
  const { token } = await registerAndLogin();

  const missingFields = await api
    .post("/transactions")
    .set(authHeader(token))
    .send({});

  assert.equal(missingFields.status, 400);
  assert.equal(missingFields.body.message, "Validation failed");
  const missingFieldsNames = missingFields.body.errors.map(
    (error) => error.field,
  );
  assert.ok(missingFieldsNames.includes("type"));
  assert.ok(missingFieldsNames.includes("amount"));
  assert.ok(missingFieldsNames.includes("category"));

  const invalidValues = await api
    .post("/transactions")
    .set(authHeader(token))
    .send({
      type: "transfer",
      amount: "not-a-number",
      category: "",
      description: "x".repeat(501),
      date: "2026-02-30",
    });

  assert.equal(invalidValues.status, 400);
  const invalidFields = invalidValues.body.errors.map((error) => error.field);
  assert.ok(invalidFields.includes("type"));
  assert.ok(invalidFields.includes("amount"));
  assert.ok(invalidFields.includes("category"));
  assert.ok(invalidFields.includes("description"));
  assert.ok(invalidFields.includes("date"));

  const zeroAmount = await addTransaction(token, { amount: 0 });
  assert.equal(zeroAmount.status, 400);

  const amountThatRoundsToZero = await addTransaction(token, { amount: 0.001 });
  assert.equal(amountThatRoundsToZero.status, 400);
  assert.ok(
    amountThatRoundsToZero.body.errors.some(
      (error) => error.field === "amount",
    ),
  );

  const amountThatOverflows = await addTransaction(token, { amount: 1e308 });
  assert.equal(amountThatOverflows.status, 400);
  assert.ok(
    amountThatOverflows.body.errors.some(
      (error) => error.message === "Amount is too large",
    ),
  );

  const unknownField = await api
    .post("/transactions")
    .set(authHeader(token))
    .send({
      type: "expense",
      amount: 10,
      category: "Food",
      note: "not allowed",
    });
  assert.equal(unknownField.status, 400);
  assert.ok(unknownField.body.errors.some((error) => error.field === "note"));
});

test("POST /transactions rejects another user's userId and trims the caller's", async () => {
  const { user, token } = await registerAndLogin();
  const otherUser = await registerAndLogin();

  const response = await api
    .post("/transactions")
    .set(authHeader(token))
    .send({
      userId: otherUser.user.id,
      type: "expense",
      amount: 100,
      category: "Food",
    });

  assert.equal(response.status, 403);
  assert.match(response.body.message, /own account/i);

  const trimmedUserId = await api
    .post("/transactions")
    .set(authHeader(token))
    .send({
      userId: `  ${user.id}  `,
      type: "expense",
      amount: 100,
      category: "Food",
    });

  assert.equal(trimmedUserId.status, 201);
  assert.equal(trimmedUserId.body.data.userId, user.id);
});

test("GET /transactions filters by user, type, category, date, month, range, and search", async () => {
  const { user, token } = await registerAndLogin();

  const transactions = [
    {
      type: "income",
      amount: 1000,
      category: "Salary",
      description: "January salary",
      date: "2026-01-01",
    },
    {
      type: "expense",
      amount: 200,
      category: "Food",
      description: "Groceries",
      date: "2026-01-15",
    },
    {
      type: "expense",
      amount: 500,
      category: "Rent",
      description: "Monthly rent",
      date: "2026-02-01",
    },
    {
      type: "expense",
      amount: 50,
      category: "Food",
      description: "Snack",
      date: "2026-02-10",
    },
  ];

  for (const transaction of transactions) {
    const response = await addTransaction(token, transaction);
    assert.equal(response.status, 201);
  }

  const all = await api.get("/transactions").set(authHeader(token));
  assert.equal(all.status, 200);
  assert.equal(all.body.count, 4);
  assert.equal(all.body.data.length, 4);
  assert.equal(all.body.data[0].date, "2026-02-10");

  const expenses = await api
    .get("/transactions")
    .query({ type: "expense" })
    .set(authHeader(token));
  assert.equal(expenses.body.count, 3);

  const food = await api
    .get("/transactions")
    .query({ category: "food" })
    .set(authHeader(token));
  assert.equal(food.body.count, 2);
  assert.ok(food.body.data.every((item) => item.category === "Food"));

  const january = await api
    .get("/transactions")
    .query({ month: "2026-01" })
    .set(authHeader(token));
  assert.equal(january.body.count, 2);

  const range = await api
    .get("/transactions")
    .query({ startDate: "2026-01-10", endDate: "2026-02-05" })
    .set(authHeader(token));
  assert.equal(range.body.count, 2);

  const exactDate = await api
    .get("/transactions")
    .query({ date: "2026-02-01" })
    .set(authHeader(token));
  assert.equal(exactDate.body.count, 1);
  assert.equal(exactDate.body.data[0].category, "Rent");

  const search = await api
    .get("/transactions")
    .query({ search: "grocer" })
    .set(authHeader(token));
  assert.equal(search.body.count, 1);
  assert.equal(search.body.data[0].description, "Groceries");

  const sameUserFilter = await api
    .get("/transactions")
    .query({ userId: user.id })
    .set(authHeader(token));
  assert.equal(sameUserFilter.body.count, 4);

  const combinedFilters = await api
    .get("/transactions")
    .query({ type: "expense", category: "Food", month: "2026-02" })
    .set(authHeader(token));
  assert.equal(combinedFilters.body.count, 1);
  assert.equal(combinedFilters.body.data[0].description, "Snack");
});

test("GET /transactions validates filters and rejects another user's userId", async () => {
  const { token } = await registerAndLogin();
  const otherUser = await registerAndLogin();

  const otherUserFilter = await api
    .get("/transactions")
    .query({ userId: otherUser.user.id })
    .set(authHeader(token));
  assert.equal(otherUserFilter.status, 403);

  const invalidType = await api
    .get("/transactions")
    .query({ type: "transfer" })
    .set(authHeader(token));
  assert.equal(invalidType.status, 400);

  const invalidRange = await api
    .get("/transactions")
    .query({ startDate: "2026-03-01", endDate: "2026-02-01" })
    .set(authHeader(token));
  assert.equal(invalidRange.status, 400);

  const unknownParameter = await api
    .get("/transactions")
    .query({ random: "value" })
    .set(authHeader(token));
  assert.equal(unknownParameter.status, 400);
});

test("GET /transactions/:id returns only the owner's transaction", async () => {
  const { token } = await registerAndLogin();
  const created = await addTransaction(token, {
    description: "Owned transaction",
  });

  const response = await api
    .get(`/transactions/${created.body.data.id}`)
    .set(authHeader(token));

  assert.equal(response.status, 200);
  assert.equal(response.body.data.id, created.body.data.id);
  assert.equal(response.body.data.description, "Owned transaction");
});

test("users cannot read, update, or delete another user's transaction", async () => {
  const owner = await registerAndLogin();
  const intruder = await registerAndLogin();

  const created = await addTransaction(owner.token);
  const transactionId = created.body.data.id;

  const getResponse = await api
    .get(`/transactions/${transactionId}`)
    .set(authHeader(intruder.token));
  const patchResponse = await api
    .patch(`/transactions/${transactionId}`)
    .set(authHeader(intruder.token))
    .send({ amount: 1 });
  const deleteResponse = await api
    .delete(`/transactions/${transactionId}`)
    .set(authHeader(intruder.token));
  const listResponse = await api
    .get("/transactions")
    .set(authHeader(intruder.token));

  assert.equal(getResponse.status, 404);
  assert.equal(patchResponse.status, 404);
  assert.equal(deleteResponse.status, 404);
  assert.equal(listResponse.body.count, 0);

  const ownerCheck = await api
    .get(`/transactions/${transactionId}`)
    .set(authHeader(owner.token));
  assert.equal(ownerCheck.status, 200);
});

test("PATCH /transactions/:id updates fields and keeps ownership", async () => {
  const { user, token } = await registerAndLogin();
  const created = await addTransaction(token);
  const transactionId = created.body.data.id;

  const response = await api
    .patch(`/transactions/${transactionId}`)
    .set(authHeader(token))
    .send({
      amount: 250.5,
      category: "Groceries",
      description: "Updated description",
      date: "2026-05-01",
    });

  assert.equal(response.status, 200);
  assert.equal(response.body.message, "Transaction updated successfully");
  assert.equal(response.body.data.amount, 250.5);
  assert.equal(response.body.data.category, "Groceries");
  assert.equal(response.body.data.description, "Updated description");
  assert.equal(response.body.data.date, "2026-05-01");
  assert.equal(response.body.data.userId, user.id);
  assert.ok(response.body.data.updatedAt);

  const emptyUpdate = await api
    .patch(`/transactions/${transactionId}`)
    .set(authHeader(token))
    .send({});
  assert.equal(emptyUpdate.status, 400);

  const changeOwner = await api
    .patch(`/transactions/${transactionId}`)
    .set(authHeader(token))
    .send({ userId: user.id });
  assert.equal(changeOwner.status, 400);

  const invalidAmount = await api
    .patch(`/transactions/${transactionId}`)
    .set(authHeader(token))
    .send({ amount: -1 });
  assert.equal(invalidAmount.status, 400);

  const unknownField = await api
    .patch(`/transactions/${transactionId}`)
    .set(authHeader(token))
    .send({ note: "not allowed" });
  assert.equal(unknownField.status, 400);
});

test("DELETE /transactions/:id removes the transaction", async () => {
  const { token } = await registerAndLogin();
  const created = await addTransaction(token);
  const transactionId = created.body.data.id;

  const response = await api
    .delete(`/transactions/${transactionId}`)
    .set(authHeader(token));

  assert.equal(response.status, 200);
  assert.equal(response.body.message, "Transaction deleted successfully");
  assert.equal(response.body.data.id, transactionId);

  const getResponse = await api
    .get(`/transactions/${transactionId}`)
    .set(authHeader(token));
  assert.equal(getResponse.status, 404);

  const secondDelete = await api
    .delete(`/transactions/${transactionId}`)
    .set(authHeader(token));
  assert.equal(secondDelete.status, 404);
});

test("missing transaction IDs return 404 for get, update, and delete", async () => {
  const { token } = await registerAndLogin();
  const missingId = crypto.randomUUID();

  const getResponse = await api
    .get(`/transactions/${missingId}`)
    .set(authHeader(token));
  const patchResponse = await api
    .patch(`/transactions/${missingId}`)
    .set(authHeader(token))
    .send({ amount: 10 });
  const deleteResponse = await api
    .delete(`/transactions/${missingId}`)
    .set(authHeader(token));

  assert.equal(getResponse.status, 404);
  assert.equal(getResponse.body.message, "Transaction not found");
  assert.equal(patchResponse.status, 404);
  assert.equal(deleteResponse.status, 404);
});
