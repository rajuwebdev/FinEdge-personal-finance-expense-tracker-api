# FinEdge Personal Finance Expense Tracker API

A beginner-friendly REST API for tracking personal income, expenses, monthly summaries, and budgets. The project uses **Node.js**, **Express 5**, **CommonJS**, **JWT authentication**, and **JSON-file persistence** so a frontend developer can study a complete backend without first learning a database. An optional no-build browser UI is included for manual testing.

> This is a learning project, not a production-ready banking system. Please read [Known limitations](#known-limitations) before deploying it.

---

## Table of contents

- [Project overview](#project-overview)
- [Features](#features)
- [Technology stack](#technology-stack)
- [Folder structure](#folder-structure)
- [Getting started](#getting-started)
- [Environment configuration](#environment-configuration)
- [Running the application](#running-the-application)
- [Browser test UI](#browser-test-ui)
- [Running tests](#running-tests)
- [API conventions](#api-conventions)
- [API endpoints](#api-endpoints)
  - [Health](#health)
  - [Users](#users)
  - [Transactions](#transactions)
  - [Summary](#summary)
  - [Budgets](#budgets)
  - [Insights](#insights)
- [End-to-end example](#end-to-end-example)
- [Data persistence and limitations](#data-persistence-and-limitations)
- [Security notes](#security-notes)
- [Known limitations](#known-limitations)
- [Future improvements](#future-improvements)
- [GitHub submission checklist](#github-submission-checklist)
- [Learning guide](#learning-guide)
- [License](#license)

---

## Project overview

FinEdge lets a user:

1. Register with a name, email, and password.
2. Log in and receive a signed JWT.
3. Record income and expense transactions.
4. Filter transactions by type, category, date, month, search text, and date range.
5. View a financial summary with totals, category spending, and monthly trends.
6. Create monthly category budgets and track spending against them.
7. Receive rule-based saving tips and suggested monthly budgets based on recent spending.
8. Exercise the API through a small browser UI served at the same address.

Every transaction, summary, budget, and insight response is scoped to the authenticated user. A user cannot read, update, or delete another user's records.

The project follows an MVC-style structure with an additional service layer:

```text
Request
  -> Route
  -> Middleware (logging, CORS, rate limit, auth, validation)
  -> Controller
  -> Service (business rules)
  -> Model (record shape)
  -> JSON file store (fs/promises)
  -> Response
```

For a detailed walkthrough, read [LEARNING_GUIDE.md](LEARNING_GUIDE.md).

---

## Features

- User registration with input validation and bcrypt password hashing.
- Case-insensitive duplicate email prevention.
- Login with bcrypt password comparison and JWT issuance.
- JWT-protected transaction, summary, budget, and insights endpoints.
- Full transaction CRUD:
  - Create, list, view, update, and delete.
  - Validation for type, amount, category, description, and date.
- Transaction filtering:
  - `userId` (must match the token), `type`, `category`, `date`, `month`, `startDate`, `endDate`, and `search`.
- Summary analytics:
  - Total income, total expenses, and current balance.
  - Category-wise expense breakdown with percentages.
  - Monthly income/expense/balance trends.
- Budget management:
  - Create and list budgets.
  - Update budgets.
  - Live spending, remaining amount, percentage used, and status.
- Rule-based insights:
  - Saving tips based on recent income, expenses, and budget usage.
  - Suggested monthly budgets for top spending categories without a budget.
  - No external AI service receives financial data.
- Optional no-build browser test UI served at `/`:
  - Register/login, add and delete transactions, summary cards, budgets, and insights.
  - Plain HTML, CSS, and JavaScript with no extra dependencies.
- In-memory TTL cache for `/summary`, with invalidation after transaction changes.
- Consistent success and error response objects.
- Custom error class and global error-handling middleware.
- Request logging middleware.
- CORS and basic IP rate limiting.
- Safe JSON persistence:
  - Missing files are treated as empty collections.
  - Corrupted JSON fails safely instead of being overwritten.
  - Writes use a temporary file plus atomic rename.
  - An in-process queue serializes read-modify-write operations.
- Automated tests with the built-in `node:test` runner and `supertest`.

---

## Technology stack

| Layer | Technology |
| --- | --- |
| Runtime | Node.js 20+ |
| Framework | Express 5 |
| Module system | CommonJS (`require` / `module.exports`) |
| Password hashing | `bcryptjs` |
| Authentication | `jsonwebtoken` (JWT) |
| Persistence | JSON files via `fs/promises` |
| Cross-origin requests | `cors` |
| Rate limiting | `express-rate-limit` |
| Environment variables | `dotenv` |
| Tests | `node:test`, `node:assert`, `supertest` |
| Development reload | `nodemon` |
| Browser test UI | Plain HTML, CSS, and JavaScript (no build step) |

No TypeScript, no database, and no frontend build tooling are required.

---

## Folder structure

```text
FinEdge-personal-finance-expense-tracker-api/
├── .env.example                 # Documented environment variables (safe to commit)
├── .gitignore                   # Ignores node_modules, .env, runtime data, logs
├── README.md                    # This file
├── LEARNING_GUIDE.md            # Beginner study guide
├── package.json                 # Scripts and dependencies
├── package-lock.json            # Reproducible dependency versions
├── server.js                    # Starts the HTTP server
├── data/
│   ├── .gitkeep                 # Keeps the folder in Git
│   ├── users.json               # Runtime data (ignored by Git, auto-created)
│   ├── transactions.json        # Runtime data (ignored by Git, auto-created)
│   └── budgets.json             # Runtime data (ignored by Git, auto-created)
├── public/
│   ├── index.html               # Browser test UI markup
│   ├── styles.css               # UI styles
│   └── app.js                   # UI logic and API calls
├── src/
│   ├── app.js                   # Express app and middleware wiring
│   ├── config/
│   │   └── env.js               # Reads and validates environment variables
│   ├── controllers/
│   │   ├── user.controller.js
│   │   ├── transaction.controller.js
│   │   ├── summary.controller.js
│   │   ├── insights.controller.js
│   │   └── budget.controller.js
│   ├── services/
│   │   ├── user.service.js
│   │   ├── transaction.service.js
│   │   ├── summary.service.js
│   │   ├── insights.service.js
│   │   └── budget.service.js
│   ├── routes/
│   │   ├── health.routes.js
│   │   ├── user.routes.js
│   │   ├── transaction.routes.js
│   │   ├── summary.routes.js
│   │   ├── insights.routes.js
│   │   └── budget.routes.js
│   ├── middleware/
│   │   ├── auth.middleware.js
│   │   ├── error.middleware.js
│   │   ├── logger.middleware.js
│   │   ├── notFound.middleware.js
│   │   ├── rateLimit.middleware.js
│   │   ├── validateUser.middleware.js
│   │   ├── validateTransaction.middleware.js
│   │   ├── validateBudget.middleware.js
│   │   ├── validateSummary.middleware.js
│   │   └── validateInsights.middleware.js
│   ├── models/
│   │   ├── user.model.js
│   │   ├── transaction.model.js
│   │   └── budget.model.js
│   └── utils/
│       ├── ApiError.js
│       ├── asyncHandler.js
│       ├── cache.js
│       ├── fileStore.js
│       ├── summaryCache.js
│       ├── token.js
│       └── validators.js
└── tests/
    ├── helpers/
    │   └── app.js
    ├── users.test.js
    ├── transactions.test.js
    ├── summary.test.js
    ├── budgets.test.js
    ├── insights.test.js
    └── health.test.js
```

Runtime JSON files are intentionally ignored by Git because they may contain personal financial information. The API creates them automatically.

---

## Getting started

### Prerequisites

- Node.js 20 or newer
- npm 9 or newer

Check your versions:

```bash
node --version
npm --version
```

### Install dependencies

```bash
git clone <your-repository-url>
cd FinEdge-personal-finance-expense-tracker-api
npm install
```

### Create your local environment file

```bash
cp .env.example .env
```

Then edit `.env` and set a long random `JWT_SECRET`. The placeholder in `.env.example` is intentionally too short for production, so the server will refuse to start in production until you replace it. On macOS/Linux you can generate one with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Never commit `.env`. It is already listed in `.gitignore`.

---

## Environment configuration

All configuration is read from `process.env`. The application does not contain a real secret.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port. |
| `NODE_ENV` | `development` | `development`, `test`, or `production`. |
| `JWT_SECRET` | generated in development | Secret used to sign JWTs. Required in production and should be at least 32 characters. |
| `JWT_EXPIRES_IN` | `1d` | Token lifetime accepted by `jsonwebtoken` (for example `1h`, `7d`). |
| `DATA_DIR` | `./data` | Folder for JSON data files. Relative paths resolve from the project root. |
| `BCRYPT_ROUNDS` | `10` | bcrypt cost factor. Higher is slower and harder to brute-force. Use `4` in tests. |
| `SUMMARY_CACHE_TTL_MS` | `30000` | Summary cache lifetime in milliseconds. `0` disables caching. |
| `RATE_LIMIT_WINDOW_MS` | `900000` | Rate-limit window (15 minutes). |
| `RATE_LIMIT_MAX` | `100` | Maximum requests per IP per window. |
| `CORS_ORIGIN` | `*` | `*` or a comma-separated list of allowed frontend origins. |
| `LOG_REQUESTS` | `true` | Set to `false` to disable request logging. |
| `BODY_LIMIT` | `10kb` | Maximum JSON request body size. |

### Development behavior without `JWT_SECRET`

If `JWT_SECRET` is missing in development, the API generates a temporary random secret and logs a warning. Tokens then stop working after a server restart. This is convenient for a first run but inconvenient for real testing. Set `JWT_SECRET` in your local `.env` for stable logins.

In production, the server refuses to start without a sufficiently long `JWT_SECRET`.

---

## Running the application

Start the server:

```bash
npm start
```

Expected output:

```text
FinEdge API running on port 3000 (development environment)
```

Start with automatic reload during development:

```bash
npm run dev
```

Test that it is running:

```bash
curl http://localhost:3000/health
```

```json
{
  "success": true,
  "message": "FinEdge Personal Finance API is running",
  "data": {
    "uptimeSeconds": 2,
    "timestamp": "2026-12-12T10:00:00.000Z"
  }
}
```

Stop the server with `Ctrl+C`.

---

## Browser test UI

The repository includes a small browser UI in `public/`. Express serves it from the same process, so there is no separate frontend install, dev server, or build step.

1. Start the API with `npm start`.
2. Open `http://localhost:3000`.
3. Register a new account, or log in with an existing one.

The UI supports:

- Registration, login, and logout.
- Adding income and expense transactions.
- Deleting transactions.
- Summary cards and a spending-by-category breakdown.
- Creating monthly budgets and viewing progress/status.
- Viewing saving tips and suggested budgets from `/insights`.

The demo stores the JWT in browser `localStorage` for simplicity. That is acceptable for local testing, but a production frontend should use an HttpOnly cookie session or a backend-for-frontend pattern instead. API calls are made with relative URLs, so the UI works only when it is served by this Express app.

---

## Running tests

The test suite uses Node's built-in test runner and `supertest`. Tests use a temporary data directory, so they never modify your real `data/*.json` files.

```bash
npm test
```

Watch mode:

```bash
npm run test:watch
```

The suite currently contains **53 tests** covering:

- Successful and failed user registration.
- Validation errors, unknown fields, and oversized bodies.
- Duplicate email prevention.
- Login success, failure, validation, and bcrypt byte limits.
- Password-hash non-exposure.
- Malformed JSON.
- Authentication requirements, malformed headers, expired tokens, and missing users.
- Transaction create, list, get, update, and delete.
- Missing transaction IDs.
- Cross-user access rejection.
- Filtering by user, type, category, date, month, range, search, and combined filters.
- Summary totals, category breakdown, monthly trends, and unsupported query rejection.
- Summary cache hits, cache invalidation, and CORS-exposed cache headers.
- Budget creation, duplicate prevention, validation, spending tracking, and status changes.
- Duplicate budget category/month updates.
- Cross-user budget access rejection.
- Insights authentication, month validation, no-data behavior, totals, saving tips, suggested budgets, overspending warnings, and user isolation.
- Browser UI HTML and static asset serving.
- Health, 404, and CORS behavior.

Example successful run:

```text
# tests 53
# pass 53
# fail 0
# duration_ms 387.382
```

---

## API conventions

### Base URL

```text
http://localhost:3000
```

### Authentication

Registration, login, and `GET /health` are public. Transaction, summary, and budget endpoints require a JWT:

```http
Authorization: Bearer <your-jwt-token>
```

Get a token from `POST /users/login`.

### Success response

Most successful responses look like:

```json
{
  "success": true,
  "message": "Transaction created successfully",
  "data": {}
}
```

List endpoints also include `count`:

```json
{
  "success": true,
  "count": 2,
  "data": []
}
```

### Error response

Validation errors include a field-level `errors` array:

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [
    {
      "field": "amount",
      "message": "Amount must be a positive number"
    }
  ]
}
```

Other errors use the same shape without necessarily including `errors`:

```json
{
  "success": false,
  "message": "Transaction not found"
}
```

### Status codes

| Code | Meaning in this API |
| --- | --- |
| `200` | Request succeeded. |
| `201` | User, transaction, or budget created. |
| `204` | CORS preflight succeeded. |
| `400` | Invalid input, query, or malformed JSON. |
| `401` | Missing, invalid, or expired token; wrong login credentials. |
| `403` | A client tried to act on another user's account. |
| `404` | Transaction, budget, or route not found. This is also used for another user's record so its existence is not revealed. |
| `409` | Duplicate email or duplicate budget. |
| `413` | JSON body too large. |
| `429` | Rate limit exceeded. |
| `500` | Unexpected server or data-storage error. |

All error responses have `success: false`.

### Money values

Amounts are stored and returned as numbers rounded to two decimal places. JavaScript floating-point arithmetic is acceptable for this learning project, but a real financial system should store integer paise/cents (or use a decimal library).

### Dates

- Transaction date: `YYYY-MM-DD`
- Month filter / budget month: `YYYY-MM`
- Timestamps such as `createdAt`: ISO 8601 strings

Impossible dates such as `2026-02-30` are rejected.

---

## API endpoints

### Health

#### `GET /health`

Public. Confirms the API is running.

**Response `200`**

```json
{
  "success": true,
  "message": "FinEdge Personal Finance API is running",
  "data": {
    "uptimeSeconds": 12,
    "timestamp": "2026-12-12T10:00:00.000Z"
  }
}
```

---

### Users

#### `POST /users`

Register a new user.

**Request body**

```json
{
  "name": "Asha Rao",
  "email": "asha@example.com",
  "password": "StrongPass123!"
}
```

**Validation rules**

- `name`: required, 2-100 characters after trimming.
- `email`: required, valid format, maximum 254 characters.
- `password`: required, at least 8 characters, at most 72 bytes (the bcrypt limit).

**Response `201`**

```json
{
  "success": true,
  "message": "User registered successfully",
  "data": {
    "id": "7c1e4f58-9e8e-4a25-9337-4ef4f3f56d70",
    "name": "Asha Rao",
    "email": "asha@example.com",
    "createdAt": "2026-12-12T10:00:00.000Z"
  }
}
```

The password hash is never returned.

**Errors**

- `400` — validation failed.
- `409` — email already registered (case-insensitive).

---

#### `POST /users/login`

Exchange email and password for a JWT.

**Request body**

```json
{
  "email": "asha@example.com",
  "password": "StrongPass123!"
}
```

**Response `200`**

```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "token": "<your-jwt-token>",
    "tokenType": "Bearer",
    "expiresIn": "1d",
    "user": {
      "id": "7c1e4f58-9e8e-4a25-9337-4ef4f3f56d70",
      "name": "Asha Rao",
      "email": "asha@example.com",
      "createdAt": "2026-12-12T10:00:00.000Z"
    }
  }
}
```

**Errors**

- `400` — missing or invalid email/password format.
- `401` — invalid email or password. The same generic message is used for both so registered emails are not exposed.

---

### Transactions

All transaction endpoints require:

```http
Authorization: Bearer <your-jwt-token>
```

The authenticated user is derived from the token. A `userId` in the body or query is optional, but if supplied it must match the token; otherwise the API returns `403`.

#### `POST /transactions`

**Request body**

```json
{
  "type": "expense",
  "amount": 450.75,
  "category": "Food",
  "description": "Weekly groceries",
  "date": "2026-12-10"
}
```

Fields:

| Field | Required | Rules |
| --- | --- | --- |
| `type` | Yes | `income` or `expense`. |
| `amount` | Yes | Positive finite number; after rounding it must be finite and at least `0.01`. Stored with at most 2 decimals. |
| `category` | Yes | Non-empty string, maximum 50 characters. |
| `description` | No | String, maximum 500 characters. Defaults to `""`. |
| `date` | No | Valid `YYYY-MM-DD`. Defaults to today. |
| `userId` | No | If present, must equal the authenticated user's ID. |

**Response `201`**

```json
{
  "success": true,
  "message": "Transaction created successfully",
  "data": {
    "id": "b3f1b2a7-8c42-4d1d-b9f6-8c3e3b2f9a10",
    "userId": "7c1e4f58-9e8e-4a25-9337-4ef4f3f56d70",
    "type": "expense",
    "amount": 450.75,
    "category": "Food",
    "description": "Weekly groceries",
    "date": "2026-12-10",
    "createdAt": "2026-12-12T10:05:00.000Z",
    "updatedAt": "2026-12-12T10:05:00.000Z"
  }
}
```

---

#### `GET /transactions`

List the authenticated user's transactions, newest first.

**Optional query parameters**

| Parameter | Example | Meaning |
| --- | --- | --- |
| `userId` | `?userId=<your-id>` | Optional compatibility filter; must equal the token's user ID. |
| `type` | `?type=expense` | `income` or `expense`. |
| `category` | `?category=Food` | Case-insensitive exact category match. |
| `date` | `?date=2026-12-10` | Exact transaction date. |
| `month` | `?month=2026-12` | Any date in that month. |
| `startDate` | `?startDate=2026-12-01` | Inclusive start date. |
| `endDate` | `?endDate=2026-12-31` | Inclusive end date. |
| `search` | `?search=grocery` | Case-insensitive text search in description and category. |

Filters can be combined. Unsupported query parameters return `400`.

Example:

```http
GET /transactions?type=expense&month=2026-12&search=food
Authorization: Bearer <your-jwt-token>
```

**Response `200`**

```json
{
  "success": true,
  "count": 2,
  "data": [
    {
      "id": "b3f1b2a7-8c42-4d1d-b9f6-8c3e3b2f9a10",
      "userId": "7c1e4f58-9e8e-4a25-9337-4ef4f3f56d70",
      "type": "expense",
      "amount": 450.75,
      "category": "Food",
      "description": "Weekly groceries",
      "date": "2026-12-10",
      "createdAt": "2026-12-12T10:05:00.000Z",
      "updatedAt": "2026-12-12T10:05:00.000Z"
    }
  ]
}
```

---

#### `GET /transactions/:id`

Return one transaction owned by the authenticated user.

- `200` — found.
- `404` — missing, or owned by another user. A `404` is used instead of `403` to avoid revealing another user's record.

---

#### `PATCH /transactions/:id`

Partially update a transaction. Provide at least one allowed field:

```json
{
  "amount": 500,
  "category": "Groceries",
  "description": "Updated description",
  "date": "2026-12-11",
  "type": "expense"
}
```

- `userId` cannot be changed.
- Unknown fields return `400`.
- The transaction must belong to the authenticated user; otherwise `404`.
- `updatedAt` is refreshed.

**Response `200`**

```json
{
  "success": true,
  "message": "Transaction updated successfully",
  "data": {
    "id": "b3f1b2a7-8c42-4d1d-b9f6-8c3e3b2f9a10",
    "userId": "7c1e4f58-9e8e-4a25-9337-4ef4f3f56d70",
    "type": "expense",
    "amount": 500,
    "category": "Groceries",
    "description": "Updated description",
    "date": "2026-12-11",
    "createdAt": "2026-12-12T10:05:00.000Z",
    "updatedAt": "2026-12-12T11:00:00.000Z"
  }
}
```

---

#### `DELETE /transactions/:id`

Delete a transaction owned by the authenticated user.

**Response `200`**

```json
{
  "success": true,
  "message": "Transaction deleted successfully",
  "data": {
    "id": "b3f1b2a7-8c42-4d1d-b9f6-8c3e3b2f9a10",
    "userId": "7c1e4f58-9e8e-4a25-9337-4ef4f3f56d70",
    "type": "expense",
    "amount": 500,
    "category": "Groceries",
    "description": "Updated description",
    "date": "2026-12-11",
    "createdAt": "2026-12-12T10:05:00.000Z",
    "updatedAt": "2026-12-12T11:00:00.000Z"
  }
}
```

A repeat delete, or a missing ID, returns `404`.

---

### Summary

#### `GET /summary`

Returns analytics for the authenticated user's transactions.

The endpoint accepts no query parameters. Unsupported parameters such as `?month=2026-01` are rejected with `400` instead of being silently ignored.

**Response `200`**

```json
{
  "success": true,
  "data": {
    "totalIncome": 5000,
    "totalExpenses": 2300,
    "currentBalance": 2700,
    "transactionCount": 4,
    "categoryBreakdown": [
      {
        "category": "Food",
        "total": 1500,
        "percentage": 65.22
      },
      {
        "category": "Rent",
        "total": 800,
        "percentage": 34.78
      }
    ],
    "monthlySummary": [
      {
        "month": "2026-01",
        "income": 5000,
        "expenses": 1500,
        "balance": 3500,
        "transactionCount": 3
      },
      {
        "month": "2026-02",
        "income": 0,
        "expenses": 800,
        "balance": -800,
        "transactionCount": 1
      }
    ],
    "generatedAt": "2026-12-12T11:00:00.000Z"
  }
}
```

Notes:

- `currentBalance = totalIncome - totalExpenses`.
- `categoryBreakdown` only includes expenses. Categories are grouped case-insensitively.
- `monthlySummary` is ordered from oldest to newest.
- Results are cached in memory for `SUMMARY_CACHE_TTL_MS` (default 30 seconds).
- The response header `X-Summary-Cache` is `HIT` or `MISS`.
- Browser clients can read `X-Summary-Cache` because it is included in the CORS exposed headers.
- Creating, updating, or deleting a transaction invalidates that user's cached summary.

---

### Budgets

All budget endpoints require authentication.

Each budget is unique per user, category, and month. Categories are compared case-insensitively.

#### `POST /budgets`

**Request body**

```json
{
  "category": "Food",
  "amount": 5000,
  "month": "2026-12"
}
```

- `category`: required, 1-50 characters.
- `amount`: required, positive number that rounds to a finite value of at least `0.01`.
- `month`: optional `YYYY-MM`; defaults to the current month.

**Response `201`**

```json
{
  "success": true,
  "message": "Budget created successfully",
  "data": {
    "id": "f8d3e1a4-7b32-4c8e-a1a2-1b2c3d4e5f60",
    "userId": "7c1e4f58-9e8e-4a25-9337-4ef4f3f56d70",
    "category": "Food",
    "amount": 5000,
    "month": "2026-12",
    "createdAt": "2026-12-12T11:10:00.000Z",
    "updatedAt": "2026-12-12T11:10:00.000Z",
    "spent": 0,
    "remaining": 5000,
    "percentUsed": 0,
    "status": "on_track"
  }
}
```

**Errors**

- `400` — invalid category, amount, or month.
- `409` — a budget already exists for that user, category, and month.

---

#### `GET /budgets`

List budgets and track spending against each one.

**Optional query**

```text
GET /budgets?month=2026-12
```

**Response `200`**

```json
{
  "success": true,
  "count": 1,
  "summary": {
    "totalBudgeted": 5000,
    "totalSpent": 450.75,
    "remaining": 4549.25
  },
  "data": [
    {
      "id": "f8d3e1a4-7b32-4c8e-a1a2-1b2c3d4e5f60",
      "userId": "7c1e4f58-9e8e-4a25-9337-4ef4f3f56d70",
      "category": "Food",
      "amount": 5000,
      "month": "2026-12",
      "createdAt": "2026-12-12T11:10:00.000Z",
      "updatedAt": "2026-12-12T11:10:00.000Z",
      "spent": 450.75,
      "remaining": 4549.25,
      "percentUsed": 9.02,
      "status": "on_track"
    }
  ]
}
```

Spending only includes **expense** transactions in the same category and month.

Status values:

| Status | Meaning |
| --- | --- |
| `on_track` | Less than 80% of the budget is spent. |
| `warning` | 80%-100% is spent. |
| `over_budget` | More than 100% is spent. |

---

#### `PATCH /budgets/:id`

Update `category`, `amount`, and/or `month`.

**Request body**

```json
{
  "amount": 4500
}
```

- At least one field is required.
- The budget must belong to the authenticated user; otherwise `404`.
- Duplicate category/month combinations return `409`.
- The response includes recalculated spending fields.

---

### Insights

All insights require authentication. The endpoint is deterministic rule-based automation; it does not call an external AI service.

#### `GET /insights`

Returns saving tips and suggested monthly budgets based on the authenticated user's transactions for the reference month and the two preceding months.

**Query parameters**

| Parameter | Required | Rules |
| --- | --- | --- |
| `month` | No | Reference month in `YYYY-MM` format. Defaults to the current month. |

Unknown query parameters and invalid months return `400`.

**Example request**

```http
GET /insights?month=2026-03
Authorization: Bearer <token>
```

**Response `200`**

```json
{
  "success": true,
  "data": {
    "referenceMonth": "2026-03",
    "analysisWindow": {
      "from": "2026-01",
      "to": "2026-03",
      "months": 3,
      "activeMonths": 3
    },
    "totals": {
      "income": 9000,
      "expenses": 6300,
      "savings": 2700,
      "savingsRate": 30
    },
    "topCategories": [
      {
        "category": "Food",
        "total": 3000,
        "monthlyAverage": 1000,
        "percentage": 47.62,
        "hasBudgetForReferenceMonth": true
      },
      {
        "category": "Rent",
        "total": 3000,
        "monthlyAverage": 1000,
        "percentage": 47.62,
        "hasBudgetForReferenceMonth": true
      },
      {
        "category": "Transport",
        "total": 300,
        "monthlyAverage": 100,
        "percentage": 4.76,
        "hasBudgetForReferenceMonth": false
      }
    ],
    "tips": [
      {
        "id": "positive-savings",
        "severity": "success",
        "title": "Savings rate on target",
        "message": "You saved 30% of income over the last 3 active month(s). Keep it up."
      },
      {
        "id": "top-category",
        "severity": "info",
        "title": "Food is your largest expense category",
        "message": "Food accounts for 47.62% of spending (3000) and averages 1000 per month."
      },
      {
        "id": "budget-warning:food",
        "severity": "warning",
        "title": "Food budget nearly used",
        "message": "You have used 88.89% of your Food budget for 2026-03. 100 remains."
      },
      {
        "id": "budget-over:rent",
        "severity": "warning",
        "title": "Rent budget exceeded",
        "message": "You exceeded your Rent budget for 2026-03 by 100. You spent 1000 of 900 (111.11%)."
      }
    ],
    "suggestedBudgets": [
      {
        "category": "Transport",
        "monthlyAverage": 100,
        "suggestedMonthlyBudget": 90,
        "potentialMonthlySavings": 10,
        "basedOnMonths": 3,
        "reason": "Average Transport spending was 100 per active month. A 10% reduction would save about 10 per month."
      }
    ],
    "generatedAt": "2026-12-13T09:00:00.000Z"
  }
}
```

How the analysis works:

- The three-month window ends at `month` and includes that month plus the two preceding months.
- `activeMonths` counts months in the window with at least one transaction. Averages use this number, so a new user is not diluted by empty months.
- `savingsRate = (income - expenses) / income * 100`. It is `null` when there is no income.
- Tips cover overspending, low or healthy savings rates, the largest expense category, budgets that are 80%-100% used, budgets over 100%, and users with no budgets.
- Suggested budgets are generated for up to three top expense categories that do not already have a budget for the reference month.
- The suggested amount is 10% below the category's monthly average, with a minimum of `0.01`.
- If the window has no transactions, the response contains only a `no-data` tip.

Insights are calculated from the user's own transactions and budgets on every request and are not cached.

---

## End-to-end example

These commands assume the server is running on port `3000`. Replace values as needed.

### 1. Register

```bash
curl -X POST http://localhost:3000/users \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Asha Rao",
    "email": "asha@example.com",
    "password": "StrongPass123!"
  }'
```

### 2. Log in

```bash
curl -X POST http://localhost:3000/users/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "asha@example.com",
    "password": "StrongPass123!"
  }'
```

Copy the `data.token` value from the response:

```bash
export TOKEN="<token-from-the-login-response>"
```

### 3. Create transactions

```bash
curl -X POST http://localhost:3000/transactions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "type": "income",
    "amount": 5000,
    "category": "Salary",
    "description": "Monthly salary",
    "date": "2026-12-01"
  }'

curl -X POST http://localhost:3000/transactions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "type": "expense",
    "amount": 450.75,
    "category": "Food",
    "description": "Weekly groceries",
    "date": "2026-12-10"
  }'
```

### 4. Filter transactions

```bash
curl "http://localhost:3000/transactions?type=expense&month=2026-12" \
  -H "Authorization: Bearer $TOKEN"
```

### 5. View the summary

```bash
curl http://localhost:3000/summary \
  -H "Authorization: Bearer $TOKEN"
```

### 6. Create and track a budget

```bash
curl -X POST http://localhost:3000/budgets \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "category": "Food",
    "amount": 2000,
    "month": "2026-12"
  }'

curl "http://localhost:3000/budgets?month=2026-12" \
  -H "Authorization: Bearer $TOKEN"
```

### 7. Update and delete a transaction

```bash
curl -X PATCH http://localhost:3000/transactions/<transaction-id> \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"amount": 500}'

curl -X DELETE http://localhost:3000/transactions/<transaction-id> \
  -H "Authorization: Bearer $TOKEN"
```

---

## Data persistence and limitations

Data is stored in three JSON arrays:

```text
data/users.json
data/transactions.json
data/budgets.json
```

The app uses `fs/promises` and a reusable `fileStore` utility.

### Safety measures implemented

- **Missing file:** treated as an empty array. The file is created on the first write.
- **Empty or invalid JSON:** the API returns a server error and does **not** replace the file with an empty array. This avoids destroying existing records.
- **Non-array JSON:** rejected instead of being overwritten.
- **Atomic writes:** data is written to a temporary file and then renamed over the real file.
- **In-process write queue:** read-modify-write operations for the same file are serialized, preventing lost updates from concurrent requests in one Node.js process.
- **No blind overwrite:** services read the current collection inside the lock, modify it, and write the complete collection.
- **Test isolation:** tests point `DATA_DIR` at a temporary directory.

### Important limitations

- JSON files are not a database. Do not use this setup for a real multi-user production service without replacing persistence.
- The write queue protects only a single Node.js process. Multiple server processes writing the same file can still race.
- There are no database transactions spanning multiple files.
- A process crash during a non-atomic external operation (for example, manual editing) can corrupt a file.
- Large files are fully read and written for every operation; performance will degrade as data grows.
- Data is stored in plain text on disk (except passwords, which are bcrypt hashes). Use disk encryption and backups if the data is real.
- Runtime `data/*.json` files are ignored by Git because they may contain personal information.

This is intentionally a learning-friendly first backend. A future version should use PostgreSQL or MongoDB with proper indexes and transactions.

---

## Security notes

Implemented protections:

- Passwords are hashed with bcrypt and never returned in API responses.
- Login uses a generic "Invalid email or password" message for unknown emails and wrong passwords.
- Login performs a bcrypt comparison even for unknown emails to reduce timing-based account enumeration.
- Duplicate emails are checked case-insensitively.
- JWTs are signed with a secret from `process.env.JWT_SECRET` and verified with an explicit `HS256` algorithm.
- JWTs are never accepted from cookies; the API expects the `Authorization` header.
- User identity always comes from the verified token, not from an untrusted body/query parameter.
- Cross-user access returns `404` to avoid revealing record existence.
- Request validation rejects malformed types, impossible dates, unknown fields, and unsupported filters.
- Insights are calculated locally from the user's own records; no financial data is sent to an external AI service.
- JSON body size is limited.
- CORS is configurable.
- Basic global IP rate limiting is enabled.
- Unknown routes and errors use a consistent safe response shape.
- Request logs do not include request bodies, so passwords are not logged.
- `.env`, `node_modules`, and runtime data JSON files are ignored by Git.
- The demo UI stores its token in `localStorage`; replace this with an HttpOnly cookie session for production.

Production checklist:

- Use HTTPS behind a reverse proxy.
- Set a long random `JWT_SECRET` and keep it out of source control.
- Replace JSON storage with a real database.
- Restrict `CORS_ORIGIN` to your frontend.
- Configure trusted proxies before relying on `req.ip` for rate limiting.
- Add stricter login rate limiting and account lockout.
- Add refresh tokens or a revocation strategy if logout is required.
- Add email verification, password reset, and audit logs.
- Run dependency audits and keep packages updated.

This project does **not** implement refresh tokens, token revocation, password reset, email verification, roles, or CSRF protection. Bearer tokens are sent in the `Authorization` header, not cookies.

---

## Known limitations

- The browser UI is a local testing tool, not a production frontend. It stores the JWT in `localStorage` and does not implement CSRF protection or HttpOnly sessions.
- No user profile, logout, password change, or account deletion endpoint. (The UI's logout only clears its local token.)
- Only registration and login exist under `/users`.
- Summary reflects all transactions for the user; it does not accept date-range filters yet.
- Insights use a fixed three-month window and deterministic rules, not machine learning or forecasting. Suggested budgets are general heuristics, not financial advice.
- Expenses are categorized manually; keyword-based auto-categorization is not implemented.
- There are no real-time transaction updates (no SSE or WebSocket); clients must re-fetch.
- Transaction list is not paginated.
- Budgets cannot be deleted yet (create, list, and update are supported).
- There is no `GET /budgets/:id` endpoint.
- JSON persistence has the concurrency and scaling limitations described above.
- Amounts use JavaScript numbers and two-decimal rounding.
- JWT tokens cannot be revoked before they expire.
- Rate-limit counters are in memory and reset on restart.
- CORS defaults to `*`, which is convenient for learning but should be restricted in production.
- Legacy transactions created before authentication was added may have a `userId` such as `"1"` that does not match a registered user. They will not appear for any authenticated user. Recreate or migrate them if needed.

---

## Future improvements

1. Replace JSON files with MongoDB or PostgreSQL.
2. Add pagination, sorting options, and date-range summary filters.
3. Add budget deletion and a single-budget endpoint.
4. Add refresh tokens and a logout/revocation mechanism.
5. Add password reset and email verification.
6. Add stricter login-specific rate limiting.
7. Add request ID tracing and structured logs.
8. Add OpenAPI/Swagger documentation.
9. Add CI (GitHub Actions) to run tests on every push.
10. Add Docker and deployment configuration.
11. Add integration tests against the real server.
12. Add frontend friendly categories (enums or user-defined category records).
13. Add keyword-based auto-categorization for expenses.
14. Add real-time transaction notifications using SSE or WebSocket.
15. Add machine-learning spending forecasts and richer personalized recommendations.
16. Add recurring transactions and notifications.
17. Add integer-based money storage for exact arithmetic.
18. Build a production frontend with secure cookie sessions and a component framework.

---

## GitHub submission checklist

Before publishing:

1. Confirm `.env` is absent from Git:

   ```bash
   git status --short
   git check-ignore -v .env
   ```

2. Confirm `node_modules` and runtime data are ignored:

   ```bash
   git check-ignore -v node_modules data/users.json
   ```

3. Confirm no secrets or personal data appear in tracked files:

   ```bash
   git grep -n "JWT_SECRET=" -- ':!.env.example'
   ```

   The only acceptable reference is the placeholder in `.env.example`.

4. Run the tests:

   ```bash
   npm test
   ```

5. Review what will be committed:

   ```bash
   git add .
   git status
   git diff --cached --stat
   ```

6. Commit with a clear message:

   ```bash
   git commit -m "Complete FinEdge expense tracker API with auth, budgets, tests, and docs"
   ```

7. Create a public repository and push **only after confirming everything looks correct**:

   ```bash
   git remote add origin <your-repository-url>
   git branch -M main
   git push -u origin main
   ```

Do not force-add ignored files. Do not upload `.env` or real financial data.

---

## Learning guide

See [LEARNING_GUIDE.md](LEARNING_GUIDE.md) for:

- Every file and its responsibility.
- The complete request flow from route to controller to service to model.
- Important Node.js and JavaScript concepts.
- Why each middleware exists.
- How asynchronous file operations work.
- How the APIs interact with each other.
- A suggested file-by-file learning order.

---

## License

ISC. See `package.json`.
