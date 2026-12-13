# FinEdge Learning Guide

This guide explains the project in plain language. It is written for a frontend developer learning backend engineering. Read it tomorrow with the code open beside you.

The goal is not just to make the tests pass. The goal is to be able to explain:

- What happens to a request from the moment it reaches the server.
- Why each file exists.
- Why the middleware order matters.
- How authentication proves who a user is.
- How data is written safely to JSON files.
- How the summary and budget calculations work.
- How the optional browser UI calls the API.
- How to test a backend API.

---

## 1. The big picture

This project is primarily an HTTP JSON API. It also serves a small static browser test UI from `public/`. A separate frontend (React, Vue, etc.) can still consume the JSON API.

The layers are:

```text
HTTP request
    |
    v
server.js            starts the HTTP server
    |
    v
src/app.js           registers global middleware and route modules
    |
    v
Route                decides which URL + HTTP method is allowed
    |
    v
Middleware           logs, checks auth, validates input
    |
    v
Controller           reads req, calls a service, sends res
    |
    v
Service              contains business rules and coordinates models/files
    |
    v
Model                creates the shape of a stored record
    |
    v
fileStore            reads/writes JSON safely
    |
    v
data/*.json          persistence
```

This is often called MVC plus a service layer:

- **Model**: data shape and record creation.
- **View**: JSON responses (there is no HTML view).
- **Controller**: HTTP input/output.
- **Service**: reusable business logic.
- **Route**: URL mapping.
- **Middleware**: reusable steps around requests.

---

## 2. Follow two requests end to end

### 2.1 Registering a user

Request:

```http
POST /users
Content-Type: application/json

{
  "name": "Asha Rao",
  "email": "asha@example.com",
  "password": "StrongPass123!"
}
```

Flow:

1. `server.js` has already started Express with `app.listen`.
2. `src/app.js` runs the global middleware:
   - `requestLogger` starts timing.
   - `cors` adds cross-origin headers.
   - `express.json()` parses the body into `req.body`.
   - `apiLimiter` counts the request.
3. Express matches `POST /users` in `src/routes/user.routes.js`.
4. `validateCreateUser` in `src/middleware/validateUser.middleware.js`:
   - Checks that the body is a JSON object.
   - Trims the name and email.
   - Validates the email format.
   - Checks password length and bcrypt's 72-byte limit.
   - Replaces `req.body` with a whitelist: `{ name, email, password }`.
   - If anything is wrong, calls `next(ApiError.badRequest(...))`.
5. `userController.registerUser` calls `userService.registerUser(req.body)`.
6. `userService.registerUser`:
   - Hashes the password with `bcrypt.hash` and `BCRYPT_ROUNDS`.
   - Calls `fileStore.updateCollection(USERS_FILE, ...)`.
7. `fileStore`:
   - Waits for any previous operation on `users.json`.
   - Reads the file, or returns `[]` if it does not exist.
   - The mutation function checks for a duplicate email inside the lock.
   - Creates a user with `createUser` (UUID, lowercased email, hash).
   - Pushes it into the array.
   - Writes the complete array with a temporary file and atomic rename.
8. The service returns `toPublicUser(user)`, which deliberately omits `passwordHash`.
9. The controller sends:

```json
{
  "success": true,
  "message": "User registered successfully",
  "data": { "id": "...", "name": "...", "email": "...", "createdAt": "..." }
}
```

10. The response finishes; `requestLogger` logs the status and duration.

### 2.2 Creating a transaction

Request:

```http
POST /transactions
Authorization: Bearer <token>
Content-Type: application/json

{
  "type": "expense",
  "amount": 450.75,
  "category": "Food",
  "description": "Weekly groceries",
  "date": "2026-12-10"
}
```

Flow:

1. Global middleware runs as above.
2. The `/transactions` router runs `router.use(authenticate)` before any transaction route.
3. `auth.middleware.js`:
   - Reads `Authorization`.
   - Extracts the token after `Bearer `.
   - Calls `verifyToken` (`jsonwebtoken.verify`).
   - Checks that the token payload has a `userId`.
   - Loads that user from `users.json`.
   - Sets `req.user` to the safe user object.
4. `validateCreateTransaction` validates and normalizes each field. Unknown types, non-number amounts, impossible dates, and too-long descriptions are rejected.
5. `transaction.controller.createTransaction`:
   - Takes `userId` out of the body.
   - If the body included a different `userId`, returns `403`.
   - Calls `transactionService.addTransaction(req.user.id, transactionData)`.
6. `transaction.service.addTransaction`:
   - Uses `fileStore.updateCollection` to read the current transaction array, create a record, push it, and write the array.
   - Cannot use a body `userId`; the authenticated ID is passed explicitly.
   - Invalidates that user's cached summary.
7. Controller responds `201`.
8. The summary endpoint will now recalculate the next time it is called.

The important security idea: **the token decides who the user is, not a `userId` field in the request body**.

---

## 3. Every file and its responsibility

### Root files

#### `package.json`

Describes the project and its dependencies.

Key scripts:

```json
"start": "node server.js"
"dev": "nodemon server.js"
"test": "node --test tests/*.test.js"
```

Dependencies:

- `express`: HTTP server and routing.
- `bcryptjs`: password hashing.
- `jsonwebtoken`: JWT signing and verification.
- `dotenv`: loads `.env` into `process.env`.
- `cors`: allows browser frontends on other origins.
- `express-rate-limit`: limits repeated requests from one IP.
- `supertest` (dev): sends requests to the Express app in tests.
- `nodemon` (dev): restarts the server after file changes.

`engines.node` requires Node 20+ because the project uses the built-in `node:test` runner.

#### `package-lock.json`

Locks exact dependency versions so `npm install` is reproducible. Commit it.

#### `server.js`

Entry point. It requires the configured environment, requires the Express app, and starts listening on the port. It also closes the server cleanly on `SIGINT` (Ctrl+C) and `SIGTERM` (deployment stop).

`server.js` does not contain routes or business logic. That keeps the app testable: tests import `src/app.js` without starting a real port.

#### `.gitignore`

Tells Git not to track generated or sensitive files:

- `node_modules/`
- `.env`
- runtime `data/*.json`
- logs, coverage, temporary files, OS/editor files

The `data/.gitkeep` exception keeps the folder itself in Git.

#### `.env.example`

A safe template that documents environment variable names. It contains placeholders, not real secrets. Copy it to `.env` locally. Never commit `.env`.

#### `README.md`

The public documentation: features, setup, API examples, limitations, security notes, and submission checklist.

#### `LEARNING_GUIDE.md`

This study guide.

### `public/`

A small, optional browser UI for manual testing. It is plain HTML/CSS/JavaScript, so it needs no build step and no extra dependency. Express serves it at `/`.

#### `public/index.html`

The login/register screen and the signed-in dashboard. The dashboard contains summary cards, a transaction form/list, budget controls, and an insights panel.

#### `public/styles.css`

Responsive layout, cards, forms, status badges, progress bars, and toast notifications. It uses plain CSS variables instead of a framework.

#### `public/app.js`

The browser-side application:

- Calls the API with relative `fetch` URLs.
- Reads the JWT from the login response and stores it in `localStorage`.
- Attaches `Authorization: Bearer <token>` to authenticated requests.
- Renders user data with `textContent`, not HTML injection.
- Handles session expiry by clearing the token and returning to the login screen.

This demo storage choice is convenient for local testing but is not a production authentication design. A real app should prefer an HttpOnly cookie session.

### `data/`

#### `data/.gitkeep`

Keeps the empty `data` folder in Git.

#### `data/users.json`

Runtime array of users. Ignored by Git because it may contain personal information. Each record includes `id`, `name`, `email`, `passwordHash`, and `createdAt`.

Only the service and auth middleware read this file. The API never returns `passwordHash`.

#### `data/transactions.json`

Runtime array of transactions. Ignored by Git. Each record includes:

- `id`
- `userId`
- `type` (`income` or `expense`)
- `amount`
- `category`
- `description`
- `date` (`YYYY-MM-DD`)
- `createdAt`
- `updatedAt`

#### `data/budgets.json`

Runtime array of budgets. Ignored by Git. Each record includes `id`, `userId`, `category`, `amount`, `month` (`YYYY-MM`), `createdAt`, and `updatedAt`.

None of these JSON files are created ahead of time. `fileStore` creates them on the first write.

### `src/config/`

#### `src/config/env.js`

The single place that reads environment variables.

Why centralize configuration?

- Defaults are defined once.
- Invalid numbers fail at startup.
- Production can require a real `JWT_SECRET`.
- Tests can point `DATA_DIR` at a temporary folder.
- No secret is hardcoded in source.

It also loads `.env` through `dotenv` unless `NODE_ENV=test`, so tests are independent of the developer's local `.env`.

If `JWT_SECRET` is missing in development, it creates a temporary random secret with `crypto.randomBytes` and warns. Tokens survive only until restart. In production, the server refuses to start without a long enough secret.

### `src/utils/`

Utilities are small reusable helpers that do not know about HTTP.

#### `src/utils/ApiError.js`

A custom error class with `statusCode`, `details`, and `isOperational`.

Examples:

```js
throw ApiError.badRequest("Validation failed", errors);
throw ApiError.unauthorized("Invalid or expired token");
throw ApiError.notFound("Transaction not found");
throw ApiError.conflict("Email already registered");
```

Why not just `throw new Error("...")`? A normal error has no HTTP status code. The global error handler would have to guess by matching message text, which is fragile. `ApiError` makes the intended status explicit.

`isOperational` distinguishes expected errors (bad input, missing record) from unexpected programming failures.

#### `src/utils/asyncHandler.js`

Wraps async controllers:

```js
const handler = asyncHandler(async (req, res) => {
  // an error here is passed to next(error)
});
```

Without it, every async controller needs its own `try/catch`. This wrapper is a small reusable function that catches rejected promises.

#### `src/utils/validators.js`

Pure validation and formatting helpers:

- `isPlainObject`
- `isValidEmail`
- `isValidDateString` (rejects impossible dates such as February 30)
- `isValidMonthString`
- `currentDateString`
- `currentMonthString`
- `roundMoney`
- `amountValidationMessage` (shared transaction/budget amount rules, including overflow protection)
- `validationError`

"Pure" means they do not read files or send responses, which makes them easy to test.

#### `src/utils/fileStore.js`

The most important infrastructure file.

`readCollection(filePath)`:

- Reads with `fs.readFile`.
- Returns `[]` for a missing file (`ENOENT`).
- Throws for empty, invalid, or non-array JSON rather than overwriting it.
- Uses `JSON.parse`.

`writeCollection(filePath, data)`:

- Creates the directory if needed.
- Writes to a temporary path.
- Renames the temporary file over the real file.
- Rename is atomic on the same filesystem, so readers never see a half-written file.

`updateCollection(filePath, mutate)`:

1. Waits for the previous operation on that file.
2. Reads the current array.
3. Calls `mutate(array)`.
4. Writes the array.
5. Returns the mutation result.

The queue (`fileQueues`) prevents two requests in the same Node process from both reading the same old array and overwriting each other's changes. It is **not** a cross-process lock. Two Node servers writing the same file can still lose data. That is a documented limitation of JSON persistence.

If the mutation throws (for example, duplicate email), nothing is written. This is why the duplicate check is inside the mutation function.

#### `src/utils/cache.js`

A tiny in-memory TTL cache built on `Map`.

- `set(key, value, ttlMs)` stores a value and an expiry timestamp.
- `get(key)` returns the value or `undefined`; expired entries are removed lazily.
- `deleteByPrefix(prefix)` removes all keys starting with a prefix (used to invalidate one user's summary).

It is per process. Restarting the server clears it. It is not shared across multiple server processes. Redis would be the production equivalent.

#### `src/utils/summaryCache.js`

Defines the per-user summary cache key and the invalidation helper. Both the summary service (reads) and transaction service (writes) use this file, so the key format cannot drift.

#### `src/utils/token.js`

Two functions:

- `signToken(userId)` creates a JWT with `jsonwebtoken`.
- `verifyToken(token)` validates the signature and expiry.

The JWT payload looks conceptually like:

```json
{ "userId": "...", "iat": 1700000000, "exp": 1700086400 }
```

`iat` = issued at, `exp` = expiry. The signature makes the payload tamper-evident. It is signed, not encrypted; do not put secrets in a JWT.

### `src/models/`

Models create and update records. They do not read files or send HTTP responses.

#### `src/models/user.model.js`

- `createUser` adds a UUID, trimmed name, lowercased email, hash, and timestamp.
- `toPublicUser` returns only safe fields. It explicitly picks fields instead of deleting `passwordHash`. This is safer if a new sensitive field is added later.

#### `src/models/transaction.model.js`

- `createTransaction` creates a UUID, rounds the amount to two decimals, trims text, defaults the date to today, and adds `createdAt` / `updatedAt`.
- `updateTransaction` applies only supported fields and refreshes `updatedAt`.

#### `src/models/budget.model.js`

- `createBudget` creates a UUID, trims category, rounds amount, and defaults month to the current month.
- `updateBudget` applies category, amount, and month changes.

### `src/services/`

Services contain business rules. Controllers should stay thin; services should be reusable and testable.

#### `src/services/user.service.js`

- `getUserById` — used by auth middleware.
- `getUserByEmail` — internal login helper.
- `registerUser` — hash password, prevent duplicate email inside the file lock, save, return public user.
- `loginUser` — find by email, compare with bcrypt, sign a JWT, return token + public user.

Note: both unknown emails and wrong passwords produce the same `401` message. This avoids leaking which emails exist.

#### `src/services/transaction.service.js`

- `getTransactions(userId, filters)` — reads all transactions, keeps only that user's records, applies filters, sorts newest first.
- `getTransactionById(id, userId)` — finds a record owned by that user or throws `404`.
- `addTransaction(userId, data)` — creates and saves, then invalidates the summary cache.
- `updateTransaction(id, userId, updates)` — updates an owned record or throws `404`.
- `deleteTransaction(id, userId)` — removes an owned record or throws `404`.

The `userId` argument is the security boundary. A transaction belonging to another user simply does not match.

Supported filters:

- exact `type`
- case-insensitive exact `category`
- text `search` in description/category
- exact `date`
- `month` prefix
- inclusive `startDate` / `endDate`

#### `src/services/summary.service.js`

`buildSummary(transactions)` is a pure function that:

- Sums income and expenses.
- Groups expenses by category (case-insensitively).
- Calculates each category's percentage of total expenses.
- Groups by month and calculates monthly income, expenses, balance, and count.
- Rounds money values.

`getSummary(userId)`:

1. Checks the cache.
2. On a miss, reads the user's transactions.
3. Builds the summary.
4. Stores it for `SUMMARY_CACHE_TTL_MS`.
5. Returns `{ summary, cacheHit }`.

#### `src/services/budget.service.js`

- `calculateSpending` sums expense transactions in the same category and month.
- `addSpending` adds `spent`, `remaining`, `percentUsed`, and `status`.
- `getBudgets` returns budgets plus totals.
- `getBudgetById` loads one owned budget and enriches it.
- `createBudget` prevents duplicates per user/category/month.
- `updateBudget` updates an owned budget, checks duplicates, and recalculates spending.

Budget status:

- `< 80%` → `on_track`
- `80%-100%` → `warning`
- `> 100%` → `over_budget`

#### `src/services/insights.service.js`

Rule-based automation that produces saving tips and suggested monthly budgets. It does not call an external AI service.

`getInsights(userId, { month })`:

1. Defaults the reference month to the current month.
2. Builds a three-month window ending at that month.
3. Reads the user's transactions and keeps only the window.
4. Reuses `buildSummary` for totals and category breakdown.
5. Counts `activeMonths` (months with at least one transaction) and uses that divisor for monthly averages.
6. Reads the reference month's budgets to detect warning/over-budget categories and avoid duplicate suggestions.
7. Generates tips and up to three suggested budgets.

Tip types:

- `no-data` — no transactions in the window.
- `overspending` — expenses exceed income.
- `low-savings` — savings rate below 20%.
- `positive-savings` — savings rate at least 20%.
- `top-category` — largest expense category.
- `budget-warning:<category>` — 80%-100% of a budget used.
- `budget-over:<category>` — budget exceeded.
- `no-budgets` — no budgets for the reference month.

Suggested budgets use the category's monthly average and propose a 10% reduction. This is deterministic and easy to test.

### `src/routes/`

Routes map HTTP methods and paths to controller functions. They also attach route-specific middleware.

#### `src/routes/health.routes.js`

`GET /health` returns uptime and a timestamp. No auth.

#### `src/routes/user.routes.js`

- `POST /users` → validate + register.
- `POST /users/login` → validate + login.

#### `src/routes/transaction.routes.js`

Applies `authenticate` to every route, then:

- `GET /transactions` → query validation + list.
- `POST /transactions` → body validation + create.
- `GET /transactions/:id` → get one.
- `PATCH /transactions/:id` → update validation + update.
- `DELETE /transactions/:id` → delete.

Route order matters. For example, a literal route such as `/summary` must be registered before `/:id` if they share a prefix. Here summary lives under a different top-level path, so there is no conflict.

#### `src/routes/summary.routes.js`

Requires auth, validates that no query parameters were supplied, then `GET /summary`.

#### `src/routes/budget.routes.js`

Requires auth, then:

- `GET /budgets` → month validation + list.
- `POST /budgets` → create validation + create.
- `PATCH /budgets/:id` → update validation + update.

#### `src/routes/insights.routes.js`

Requires auth, validates the optional `month` query parameter, then `GET /insights`.

### `src/middleware/`

Middleware functions receive `(req, res, next)` and either continue with `next()` or end the request.

#### `src/middleware/logger.middleware.js`

Logs method, URL, status, and duration after the response finishes. It does not log bodies, so passwords are not written to logs. Disabled during tests.

#### `src/middleware/rateLimit.middleware.js`

Limits requests per IP per window. The default is 100 requests per 15 minutes. It returns a consistent `429` JSON error. Skipped during tests so tests are deterministic.

#### `src/middleware/auth.middleware.js`

Extracts the Bearer token, verifies it, looks up the user, and sets `req.user`.

Why look up the user? It catches tokens for deleted or missing users and keeps `req.user` limited to safe public fields.

#### `src/middleware/validateUser.middleware.js`

Handles registration and login validation. It whitelists accepted fields, so a client cannot inject a `passwordHash` or other unexpected value.

#### `src/middleware/validateTransaction.middleware.js`

Three functions:

- `validateCreateTransaction`
- `validateUpdateTransaction`
- `validateTransactionQuery`

They check types, ranges, lengths, allowed fields, supported query parameters, date validity, and date range order.

#### `src/middleware/validateBudget.middleware.js`

Validates budget creation, updates, and the optional month filter. Unknown fields and query parameters are rejected.

#### `src/middleware/validateSummary.middleware.js`

The summary endpoint has no supported query parameters. This middleware rejects any that are supplied instead of silently ignoring them and returning all-time totals.

#### `src/middleware/validateInsights.middleware.js`

Allows only the optional `month` query parameter, validates `YYYY-MM`, and rejects unknown parameters with a `400`.

#### `src/middleware/notFound.middleware.js`

Runs when no route matched. It forwards a 404 `ApiError` to the global error handler, so unknown routes use the same JSON shape as other errors.

#### `src/middleware/error.middleware.js`

The global error handler. Express identifies it by its four arguments:

```js
(err, req, res, next)
```

It:

- Converts malformed JSON errors into a clean `400`.
- Converts oversized bodies into `413`.
- Uses `err.statusCode` when available.
- Logs unexpected server errors.
- Hides internal details in production.
- Sends `{ success: false, message, errors? }`.

Every controller and middleware must call `next(error)` for this to work.

### `src/controllers/`

Controllers are the HTTP boundary. They read request data, call services, and send responses. They do not contain file access or complex calculations.

#### `src/controllers/user.controller.js`

- `registerUser` → `201` with public user.
- `loginUser` → `200` with token and public user.

#### `src/controllers/transaction.controller.js`

- Verifies body/query `userId` matches the token if supplied.
- Always uses `req.user.id` for service calls.
- Sends `200`/`201` with consistent response objects.

#### `src/controllers/summary.controller.js`

Calls the summary service and sets `X-Summary-Cache: HIT|MISS`.

#### `src/controllers/budget.controller.js`

Creates, lists, and updates budgets. The list response includes totals and each budget's spending data.

#### `src/controllers/insights.controller.js`

Passes the optional `month` query parameter to the insights service and returns the generated tips and suggested budgets.

### `src/app.js`

The application composition root:

1. Creates Express.
2. Disables `x-powered-by` (small security hardening).
3. Registers request logging.
4. Registers CORS.
5. Parses JSON with a size limit.
6. Registers the rate limiter.
7. Serves static files from `public/` (the optional browser UI).
8. Registers route modules.
9. Registers 404 handling.
10. Registers the global error handler.

Why this order?

- Logging should see every request, including parse failures.
- CORS should run before route responses.
- Body parsing must happen before validation/controllers.
- Rate limiting should protect routes.
- Static assets are served before API routes; unmatched paths fall through.
- Auth/validation are route-specific.
- 404 must come after all valid routes.
- Error handling must be last.

### `tests/`

#### `tests/helpers/app.js`

Shared test setup:

- Sets `NODE_ENV=test` and generates a random test-only JWT secret.
- Lowers bcrypt rounds to 4 for speed.
- Creates a unique temporary `DATA_DIR`.
- Requires the app so configuration uses those values.
- Provides `api` (supertest), `registerAndLogin`, `addTransaction`, `addBudget`, and `authHeader`.
- Removes the temporary directory on process exit.

Tests never touch your real data.

#### `tests/users.test.js`

Covers registration success, validation failures, unknown fields, duplicate email, login success/failure, bcrypt byte limits, oversized bodies, password hash non-exposure, and malformed JSON.

#### `tests/transactions.test.js`

Covers auth requirements, malformed/expired/missing-user tokens, create, validation, unknown fields, user isolation, filters, get one, update, delete, and missing IDs.

#### `tests/summary.test.js`

Covers summary math, category grouping, monthly trends, empty summaries, caching, cache invalidation after create/update/delete, CORS-exposed cache headers, and user isolation.

#### `tests/budgets.test.js`

Covers auth, creation, duplicate prevention, validation, spending calculations, update/status transitions, duplicate update prevention, and user isolation.

#### `tests/insights.test.js`

Covers auth, month validation, the default month, no-data behavior, totals, saving tips, suggested budgets, overspending warnings, and user isolation.

#### `tests/health.test.js`

Covers health, the browser UI and its static assets, 404 responses, CORS headers, and preflight.

---

## 4. Middleware order and why it matters

Global order in `src/app.js`:

| Order | Middleware | Why |
| --- | --- | --- |
| 1 | `requestLogger` | Logs every request, including ones that fail body parsing. |
| 2 | `cors` | Adds browser access headers and answers preflight requests. |
| 3 | `express.json` | Turns the raw JSON body into `req.body`. |
| 4 | `apiLimiter` | Rejects floods early. |
| 5 | `express.static` | Serves the browser UI; unmatched files fall through. |
| 6 | Routers | Match URL + method. |
| 7 | `authenticate` | Route-level: proves who the user is. |
| 8 | Validation middleware | Route-level: rejects bad input before business logic. |
| 9 | Controller | Sends the response. |
| 10 | `notFound` | Only runs if no route matched. |
| 11 | `errorHandler` | Catches every forwarded error. |

If the error handler were registered before the routes, errors from later routes would go to Express's default HTML error page instead of our JSON handler.

---

## 5. How errors travel

1. A service throws `ApiError.notFound("Transaction not found")`.
2. The controller is wrapped by `asyncHandler`, which calls `next(error)`.
3. Express skips normal middleware and goes to the four-argument error handler.
4. The handler reads `statusCode`, builds the JSON response, and sends it.

This is why controllers do not repeat `try/catch` everywhere.

Operational errors (4xx) are expected. Unexpected 5xx errors are logged with a stack trace but return a safe generic message in production.

---

## 6. Async file operations, atomic writes, and the queue

`fs/promises` returns promises. With `async/await`:

```js
const raw = await fs.readFile(filePath, "utf8");
```

Node can do other work while waiting for the disk. This does not block the event loop the way `fs.readFileSync` would.

Reading and then writing has a race condition:

```text
Request A reads [1, 2]
Request B reads [1, 2]
Request A writes [1, 2, 3]
Request B writes [1, 2, 4]   <-- 3 is lost
```

`fileStore.updateCollection` fixes this inside one process by chaining operations for the same file:

```text
A read -> A mutate -> A write -> B read -> B mutate -> B write
```

It also writes to a temporary file and renames it:

```text
write users.json.123.tmp
rename users.json.123.tmp -> users.json
```

Renaming is atomic on the same filesystem, so another reader sees either the old complete file or the new complete file, not a partial write.

This is a nice improvement, but it is not a real database transaction. It does not protect multiple processes. Document that honestly.

---

## 7. Authentication and authorization

### Authentication

Authentication answers: **Who are you?**

1. Registration stores a bcrypt hash, never the plain password.
2. Login compares the supplied password using `bcrypt.compare`.
3. Unknown emails still run a comparison against a dummy hash so response timing does not obviously reveal registered addresses.
4. On success, the server signs a JWT containing the user's ID.
5. The client sends the token on later requests:

```http
Authorization: Bearer <token>
```

6. `auth.middleware.js` verifies the signature and expiry.
7. The server loads the user by ID and sets `req.user`.

### Authorization

Authorization answers: **Are you allowed to do this?**

The services always receive `req.user.id` and filter records by it. For example:

```js
transaction.userId === userId
```

If a record exists but belongs to someone else, the API returns `404`. This avoids confirming that another user's transaction exists.

### Why hash passwords?

A hash is one-way. If the data file leaks, attackers do not get plain passwords. bcrypt also adds a random salt and a deliberately slow cost factor, making brute-force attempts expensive. `bcryptjs` is pure JavaScript, which is convenient for a learning project.

### JWT tradeoffs

A JWT is stateless: the server does not store sessions. That scales well and is easy to use with frontends.

Tradeoffs:

- A token cannot be revoked easily before it expires.
- Logout is a client-side action unless you add a blocklist or refresh-token system.
- If a token leaks, it is usable until expiry.
- Store tokens carefully in the frontend. Avoid putting sensitive data in the payload; it is readable.

This project uses short-lived-by-default tokens (`1d`). Production systems often use a short access token plus a refresh token.

---

## 8. How the APIs interact

```text
POST /users
    -> users.json

POST /users/login
    -> reads users.json
    -> returns JWT

POST/PATCH/DELETE /transactions
    -> writes transactions.json
    -> clears that user's summary cache

GET /transactions
    -> reads transactions.json
    -> filters by authenticated userId

GET /summary
    -> reads cached summary or transactions.json
    -> calculates totals/trends
    -> writes cache

POST/GET/PATCH /budgets
    -> reads/writes budgets.json
    -> reads transactions.json to calculate spending

GET /insights
    -> reads transactions.json for the 3-month window
    -> reads budgets.json for the reference month
    -> calculates totals, tips, and suggested budgets
```

Important relationships:

- A user has many transactions.
- A user has many budgets.
- A budget belongs to one category and one month.
- Budget spending is calculated, not stored. If a transaction is added later, the next budget request recalculates it.
- Summary spending is calculated, not stored. The cache is only a performance optimization.
- There are no enforced foreign keys in JSON. A transaction's `userId` should match a user, but the file store does not enforce that. Auth prevents new orphan records, but old/manual data can be inconsistent.

### Browser test UI

`public/app.js` is a separate client of the same JSON API:

```text
Browser form
    -> public/app.js fetch("/transactions")
    -> Authorization: Bearer <JWT>
    -> Express route -> middleware -> controller -> service -> data/*.json
    -> JSON response
    -> public/app.js updates the DOM
```

The UI never imports server code. It only knows the public HTTP contract. That is the same relationship a React or mobile client would have.

The JWT is stored in `localStorage` for demo convenience. This means JavaScript on the page can read it. A production design would use an HttpOnly cookie or a backend-for-frontend session instead.

---

## 9. Important JavaScript and Node.js concepts used

### CommonJS

```js
const express = require("express");
module.exports = app;
```

This project intentionally stays on CommonJS. Do not switch to `import` unless you also change `package.json` to `"type": "module"` and update all requires.

### `process.env`

Environment variables are strings. Numbers must be parsed:

```js
const port = Number(process.env.PORT || 3000);
```

`src/config/env.js` validates them once.

### Promises and `async/await`

A function marked `async` always returns a promise. `await` pauses that function until the promise settles. It does not block the whole Node process.

### Array methods

Used heavily:

- `filter` — keep matching records.
- `find` — find one record.
- `findIndex` — find a record's position for an update/delete.
- `map` — transform records.
- `reduce` — accumulate totals.
- `sort` — order results.
- `splice` — remove an item in place.

### Destructuring and spread

```js
const { type, amount, category } = req.body;
const next = { ...existing, amount };
```

Spread creates a shallow copy. For flat records like transactions, that is enough.

### `Map`

Used for category and monthly grouping because keys can be looked up quickly and insertion order is preserved. A plain object would work too, but `Map` avoids key collisions with names like `__proto__`.

### JSON

- `JSON.parse` turns text into a value.
- `JSON.stringify(value, null, 2)` pretty-prints for file storage.
- JSON cannot store `undefined`, functions, or `Date` objects directly. This project stores dates as ISO strings.

### HTTP status codes

- `200` OK
- `201` Created
- `204` No Content
- `400` Bad Request
- `401` Unauthorized (authentication missing/invalid)
- `403` Forbidden (authenticated but not allowed)
- `404` Not Found
- `409` Conflict (duplicate)
- `429` Too Many Requests
- `500` Internal Server Error

### UUIDs

`crypto.randomUUID()` creates IDs that are very unlikely to collide. They are not sequential, which is useful for public APIs.

### Date handling

`new Date().toISOString()` gives a UTC timestamp. `slice(0, 10)` gives `YYYY-MM-DD`. `slice(0, 7)` gives `YYYY-MM`.

String comparison works for ISO dates because they sort lexicographically.

### Rounding money

```js
Math.round((value + Number.EPSILON) * 100) / 100
```

This keeps two decimal places for readability. It is still floating-point math. For real money, store integer cents/paise.

### Testing

`node:test` provides `test()` and assertions come from `node:assert/strict`.

`supertest` sends HTTP requests directly to the Express app without starting a separate port:

```js
const response = await api.post("/users").send({ ... });
```

That makes tests fast and deterministic.

The test helper sets `BCRYPT_ROUNDS=4`, because bcrypt with cost 10 would make many test registrations slow. Lower rounds are fine for tests; production should use a higher cost.

---

## 10. Why each middleware is required

- **Logger**: gives visibility into real traffic and response times.
- **CORS**: browsers block cross-origin requests unless the API allows the origin.
- **JSON parser**: without it, `req.body` is not an object.
- **Rate limiter**: reduces abuse and accidental request floods.
- **Auth**: proves identity and supplies a trusted `userId`.
- **Validation**: prevents bad or malicious data from reaching services; also whitelists fields.
- **404 handler**: returns JSON instead of Express's default HTML for unknown routes.
- **Error handler**: guarantees a consistent error shape and prevents stack traces reaching clients.
- **asyncHandler**: routes rejected promises into the error handler.

---

## 11. Suggested file-by-file learning order

### Session 1 — Project and server

1. `package.json`
2. `.env.example`
3. `.gitignore`
4. `server.js`
5. `src/app.js`
6. `src/routes/health.routes.js`

Run `npm start` and call `/health`. Understand how a request reaches a route.

### Session 2 — Configuration, errors, and utilities

7. `src/config/env.js`
8. `src/utils/ApiError.js`
9. `src/utils/asyncHandler.js`
10. `src/utils/validators.js`

Trace what happens when validation fails and how the error reaches the client.

### Session 3 — Data storage and models

11. `src/models/user.model.js`
12. `src/models/transaction.model.js`
13. `src/models/budget.model.js`
14. `src/utils/fileStore.js`

Read `fileStore` slowly. Understand the queue, missing-file behavior, invalid-JSON behavior, and atomic rename.

### Session 4 — Users and authentication

15. `src/middleware/validateUser.middleware.js`
16. `src/services/user.service.js`
17. `src/controllers/user.controller.js`
18. `src/routes/user.routes.js`
19. `src/utils/token.js`
20. `src/middleware/auth.middleware.js`

Register and log in with curl. Decode the JWT payload at jwt.io (never paste real production secrets) and inspect `iat` / `exp`.

### Session 5 — Transactions

21. `src/middleware/validateTransaction.middleware.js`
22. `src/services/transaction.service.js`
23. `src/controllers/transaction.controller.js`
24. `src/routes/transaction.routes.js`

Create two users and prove that one cannot see the other's transaction. Then test every filter.

### Session 6 — Summary and cache

25. `src/utils/cache.js`
26. `src/services/summary.service.js`
27. `src/controllers/summary.controller.js`
28. `src/middleware/validateSummary.middleware.js`
29. `src/routes/summary.routes.js`

Call `/summary` twice and compare `X-Summary-Cache`. Add a transaction and call again.

### Session 7 — Budgets

30. `src/models/budget.model.js`
31. `src/services/budget.service.js`
32. `src/middleware/validateBudget.middleware.js`
33. `src/controllers/budget.controller.js`
34. `src/routes/budget.routes.js`

Create a budget, add expenses, and watch `spent`, `remaining`, `percentUsed`, and `status`.

### Session 8 — Insights

35. `src/services/insights.service.js`
36. `src/middleware/validateInsights.middleware.js`
37. `src/controllers/insights.controller.js`
38. `src/routes/insights.routes.js`

Create transactions across three months, add a budget, and explain each tip and suggested budget. Then call the endpoint as a second user and confirm the response contains no shared data.

### Session 9 — Global behavior

39. `src/middleware/logger.middleware.js`
40. `src/middleware/rateLimit.middleware.js`
41. `src/middleware/notFound.middleware.js`
42. `src/middleware/error.middleware.js`

Review the order in `src/app.js` and explain why each line is where it is.

### Session 10 — Tests and documentation

43. `tests/helpers/app.js`
44. `tests/users.test.js`
45. `tests/transactions.test.js`
46. `tests/summary.test.js`
47. `tests/budgets.test.js`
48. `tests/insights.test.js`
49. `tests/health.test.js`
50. `README.md`
51. `LEARNING_GUIDE.md`

Run `npm test`, then pick one test and trace it through every layer.

### Session 11 — Browser test UI

52. `public/index.html`
53. `public/styles.css`
54. `public/app.js`

Run `npm start`, open `http://localhost:3000`, and use the UI as a real client. Then compare a form submission with the equivalent `curl` request in the README.

---

## 12. Interview questions you should be able to answer

1. **Why is there both a controller and a service?**
   Controllers handle HTTP-specific concerns; services hold reusable business rules. This keeps both easier to test and change.

2. **How do you stop one user from reading another user's transactions?**
   The JWT proves identity. The service filters by `req.user.id`. A mismatched record returns `404`.

3. **Why return 404 instead of 403 for another user's transaction?**
   It avoids revealing that the record exists. This is a common privacy practice.

4. **Why hash passwords instead of encrypting them?**
   The server never needs the original password. A one-way hash is safer. bcrypt also salts and slows down brute-force attempts.

5. **Why use a JWT? What are its downsides?**
   It is stateless and simple for APIs, but revocation and logout are harder, and leaked tokens remain valid until expiry.

6. **Why validate in middleware before the controller?**
   Invalid data never reaches business logic or files. It also centralizes field whitelisting and error formatting.

7. **Why is the `userId` in the body not trusted?**
   Anyone can send any body. The signed token is the trustworthy source of identity.

8. **Why write to a temporary file and rename?**
   To avoid exposing a half-written JSON file if the process crashes during a write.

9. **What does the file queue protect against?**
   Lost updates from two requests in the same process reading the same old array. It does not protect multiple processes.

10. **Why cache the summary?**
    It recalculates by reading every transaction, so repeated calls are wasteful. A short TTL cache helps. Transaction mutations invalidate the user's cache so data stays current.

11. **Why not cache the budget spending too?**
    It is cheap at this scale and depends on transactions changing. If needed, it could use the same invalidation pattern.

12. **What would you change for production?**
    A real database with transactions and indexes, HTTPS, strict CORS, stronger rate limiting, refresh tokens/revocation, structured logs, pagination, monitoring, backups, and possibly integer money storage.

13. **What happens if the JSON file is corrupted?**
    `fileStore` throws a 500 and refuses to overwrite it, protecting existing data. The operator must inspect or restore the file.

14. **Why are tests using a temporary data directory?**
    They must be repeatable and must never change the developer's real data. A fresh directory also removes order dependence.

---

## 13. Small exercises for tomorrow

Try these after reading the code:

1. Add a `GET /budgets/:id` endpoint.
2. Add `DELETE /budgets/:id` with ownership checks and tests.
3. Add pagination (`limit`, `offset`) to `GET /transactions`.
4. Add `startDate` / `endDate` filters to `/summary`.
5. Add a `GET /users/me` endpoint that returns `req.user`.
6. Add an `X-Request-Id` header and include it in logs.
7. Write a test that proves a malformed token cannot create a transaction.
8. Explain every line of `fileStore.updateCollection` out loud.
9. Draw the request flow for `PATCH /budgets/:id` from memory.
10. Replace JSON storage with MongoDB and compare the tradeoffs.

If you can do these, you can confidently explain this project in an interview.
