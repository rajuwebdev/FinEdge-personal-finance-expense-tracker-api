const { test } = require("node:test");
const assert = require("node:assert/strict");

const {
  api,
  uniqueEmail,
  registerAndLogin,
} = require("./helpers/app");

test("POST /users creates a user and never exposes the password hash", async () => {
  const email = uniqueEmail();
  const response = await api.post("/users").send({
    name: "  Alice Example  ",
    email: email.toUpperCase(),
    password: "Password123!",
  });

  assert.equal(response.status, 201);
  assert.equal(response.body.success, true);
  assert.equal(response.body.message, "User registered successfully");
  assert.equal(response.body.data.name, "Alice Example");
  assert.equal(response.body.data.email, email);
  assert.ok(response.body.data.id);
  assert.ok(response.body.data.createdAt);
  assert.equal("passwordHash" in response.body.data, false);
  assert.equal(JSON.stringify(response.body).includes("passwordHash"), false);
});

test("POST /users rejects missing required fields", async () => {
  const response = await api.post("/users").send({});

  assert.equal(response.status, 400);
  assert.equal(response.body.success, false);
  assert.equal(response.body.message, "Validation failed");

  const fields = response.body.errors.map((error) => error.field);
  assert.ok(fields.includes("name"));
  assert.ok(fields.includes("email"));
  assert.ok(fields.includes("password"));
});

test("POST /users rejects an invalid email", async () => {
  const response = await api.post("/users").send({
    name: "Invalid Email",
    email: "not-an-email",
    password: "Password123!",
  });

  assert.equal(response.status, 400);
  assert.ok(
    response.body.errors.some((error) => error.field === "email"),
  );
});

test("POST /users rejects a short password", async () => {
  const response = await api.post("/users").send({
    name: "Short Password",
    email: uniqueEmail(),
    password: "short",
  });

  assert.equal(response.status, 400);
  assert.ok(
    response.body.errors.some((error) => error.field === "password"),
  );
});

test("POST /users rejects unknown fields", async () => {
  const response = await api.post("/users").send({
    name: "Extra Fields",
    email: uniqueEmail(),
    password: "Password123!",
    role: "admin",
  });

  assert.equal(response.status, 400);
  assert.ok(response.body.errors.some((error) => error.field === "role"));
});

test("POST /users prevents duplicate email registration case-insensitively", async () => {
  const email = uniqueEmail();
  const payload = {
    name: "Duplicate User",
    email,
    password: "Password123!",
  };

  const firstResponse = await api.post("/users").send(payload);
  const secondResponse = await api.post("/users").send({
    ...payload,
    email: email.toUpperCase(),
  });

  assert.equal(firstResponse.status, 201);
  assert.equal(secondResponse.status, 409);
  assert.equal(secondResponse.body.success, false);
  assert.equal(secondResponse.body.message, "Email already registered");
});

test("POST /users/login returns a token and safe user data", async () => {
  const email = uniqueEmail();
  const password = "Password123!";

  await api.post("/users").send({
    name: "Login User",
    email,
    password,
  });

  const response = await api
    .post("/users/login")
    .send({ email: email.toUpperCase(), password });

  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.message, "Login successful");
  assert.equal(typeof response.body.data.token, "string");
  assert.equal(response.body.data.tokenType, "Bearer");
  assert.equal(response.body.data.user.email, email);
  assert.equal("passwordHash" in response.body.data.user, false);
  assert.equal(JSON.stringify(response.body).includes("passwordHash"), false);
});

test("POST /users/login rejects a wrong password and unknown email", async () => {
  const { email } = await registerAndLogin();

  const wrongPassword = await api
    .post("/users/login")
    .send({ email, password: "WrongPassword123!" });

  const unknownEmail = await api.post("/users/login").send({
    email: uniqueEmail("nobody"),
    password: "Password123!",
  });

  assert.equal(wrongPassword.status, 401);
  assert.equal(unknownEmail.status, 401);
  assert.equal(
    wrongPassword.body.message,
    "Invalid email or password",
  );
  assert.equal(unknownEmail.body.message, "Invalid email or password");
});

test("POST /users/login validates credentials and rejects unknown fields", async () => {
  const missing = await api.post("/users/login").send({});
  assert.equal(missing.status, 400);
  const missingFields = missing.body.errors.map((error) => error.field);
  assert.ok(missingFields.includes("email"));
  assert.ok(missingFields.includes("password"));

  const tooLong = await api.post("/users/login").send({
    email: uniqueEmail(),
    password: "a".repeat(73),
  });
  assert.equal(tooLong.status, 400);
  assert.ok(tooLong.body.errors.some((error) => error.field === "password"));

  const unknownField = await api.post("/users/login").send({
    email: uniqueEmail(),
    password: "Password123!",
    role: "admin",
  });
  assert.equal(unknownField.status, 400);
  assert.ok(unknownField.body.errors.some((error) => error.field === "role"));
});

test("oversized JSON bodies return a consistent 413 error", async () => {
  const response = await api.post("/users").send({
    name: "x".repeat(11000),
    email: uniqueEmail(),
    password: "Password123!",
  });

  assert.equal(response.status, 413);
  assert.equal(response.body.success, false);
  assert.equal(response.body.message, "Request body is too large");
});

test("malformed JSON returns a consistent 400 error", async () => {
  const response = await api
    .post("/users")
    .set("Content-Type", "application/json")
    .send('{"name": "Broken JSON"');

  assert.equal(response.status, 400);
  assert.equal(response.body.success, false);
  assert.equal(response.body.message, "Malformed JSON in request body");
});
