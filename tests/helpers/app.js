const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");

// Configure the app before requiring it. Tests use an isolated temporary
// data directory so they never touch the developer's real data files.
process.env.NODE_ENV = "test";
// Generate a fresh secret for this test process. It is never used outside
// tests and is not stored in the repository.
process.env.JWT_SECRET = crypto.randomBytes(32).toString("hex");
process.env.JWT_EXPIRES_IN = "1h";
process.env.BCRYPT_ROUNDS = "4";
process.env.SUMMARY_CACHE_TTL_MS = "60000";
process.env.LOG_REQUESTS = "false";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "finedge-api-test-"));
process.env.DATA_DIR = dataDir;

const request = require("supertest");
const app = require("../../src/app");

const api = request(app);

// The synchronous cleanup runs when this test process exits. It is safe even
// when several test files share the same process.
process.once("exit", () => {
  try {
    fs.rmSync(dataDir, { recursive: true, force: true });
  } catch (error) {
    // Best-effort cleanup only.
  }
});

const uniqueEmail = (prefix = "user") => {
  return `${prefix}-${crypto.randomUUID()}@example.com`;
};

const authHeader = (token) => {
  return { Authorization: `Bearer ${token}` };
};

const registerAndLogin = async (overrides = {}) => {
  const email = overrides.email || uniqueEmail();
  const password = overrides.password || "Password123!";
  const name = overrides.name || "Test User";

  const registerResponse = await api.post("/users").send({
    name,
    email,
    password,
  });

  if (registerResponse.status !== 201) {
    throw new Error(
      `Could not create test user: ${JSON.stringify(registerResponse.body)}`,
    );
  }

  const loginResponse = await api.post("/users/login").send({
    email,
    password,
  });

  if (loginResponse.status !== 200) {
    throw new Error(
      `Could not log in test user: ${JSON.stringify(loginResponse.body)}`,
    );
  }

  return {
    user: registerResponse.body.data,
    token: loginResponse.body.data.token,
    email,
    password,
  };
};

const addTransaction = (token, overrides = {}) => {
  return api
    .post("/transactions")
    .set(authHeader(token))
    .send({
      type: "expense",
      amount: 100,
      category: "Food",
      description: "Test transaction",
      date: "2026-01-15",
      ...overrides,
    });
};

const addBudget = (token, overrides = {}) => {
  return api
    .post("/budgets")
    .set(authHeader(token))
    .send({
      category: "Food",
      amount: 1000,
      month: "2026-03",
      ...overrides,
    });
};

module.exports = {
  api,
  dataDir,
  uniqueEmail,
  authHeader,
  registerAndLogin,
  addTransaction,
  addBudget,
};
