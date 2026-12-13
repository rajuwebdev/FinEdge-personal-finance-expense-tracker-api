const path = require("path");
const express = require("express");
const cors = require("cors");

const env = require("./config/env");
const healthRoutes = require("./routes/health.routes");
const userRoutes = require("./routes/user.routes");
const transactionRoutes = require("./routes/transaction.routes");
const summaryRoutes = require("./routes/summary.routes");
const insightsRoutes = require("./routes/insights.routes");
const budgetRoutes = require("./routes/budget.routes");
const requestLogger = require("./middleware/logger.middleware");
const apiLimiter = require("./middleware/rateLimit.middleware");
const notFound = require("./middleware/notFound.middleware");
const errorHandler = require("./middleware/error.middleware");

const app = express();

app.disable("x-powered-by");

// Log first so every request, including malformed ones, is visible.
app.use(requestLogger);

// Allow the frontend to call the API from another origin.
const allowedOrigins =
  env.corsOrigin === "*"
    ? "*"
    : env.corsOrigin.split(",").map((origin) => origin.trim());

app.use(
  cors({
    origin: allowedOrigins,
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    exposedHeaders: ["X-Summary-Cache", "Retry-After"],
  }),
);

// Parse JSON bodies with a small limit to reject huge payloads.
app.use(express.json({ limit: env.bodyLimit }));

// Basic request-rate protection.
app.use(apiLimiter);

// Serve the optional browser test UI. It is plain HTML/CSS/JS, so there is no
// build step and API requests stay same-origin.
app.use(express.static(path.join(__dirname, "..", "public")));

// Routes
app.use("/health", healthRoutes);
app.use("/users", userRoutes);
app.use("/transactions", transactionRoutes);
app.use("/summary", summaryRoutes);
app.use("/insights", insightsRoutes);
app.use("/budgets", budgetRoutes);

// 404 for unknown routes, then the global error handler.
app.use(notFound);
app.use(errorHandler);

module.exports = app;
