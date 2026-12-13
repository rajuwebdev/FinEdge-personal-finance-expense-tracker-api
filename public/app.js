"use strict";

const SESSION_KEY = "finedge.demo.session";

const MONEY_FORMATTER = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const DATE_FORMATTER = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric",
});

const MONTH_FORMATTER = new Intl.DateTimeFormat(undefined, {
  month: "short",
  year: "numeric",
});

const STATUS_LABELS = {
  on_track: "On track",
  warning: "Near limit",
  over_budget: "Over budget",
};

const state = {
  token: "",
  user: null,
};

const $ = (id) => document.getElementById(id);

const el = (tagName, className, text) => {
  const node = document.createElement(tagName);

  if (className) {
    node.className = className;
  }

  if (text !== undefined) {
    node.textContent = text;
  }

  return node;
};

const clear = (node) => {
  while (node.firstChild) {
    node.removeChild(node.firstChild);
  }
};

const formatMoney = (value) => {
  const number = Number(value);
  return MONEY_FORMATTER.format(Number.isFinite(number) ? number : 0);
};

const formatDate = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value || "";
  }

  return DATE_FORMATTER.format(new Date(`${value}T00:00:00`));
};

const formatMonth = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}$/.test(value)) {
    return value || "";
  }

  const [year, month] = value.split("-").map(Number);
  return MONTH_FORMATTER.format(new Date(year, month - 1, 1));
};

const pluralize = (count, singular, plural = `${singular}s`) => {
  return `${count} ${count === 1 ? singular : plural}`;
};

const currentDate = () => new Date().toISOString().slice(0, 10);

const setDefaultFormValues = () => {
  const today = currentDate();
  const dateInput = $("transaction-date");
  const monthInput = $("budget-month");

  if (dateInput && !dateInput.value) {
    dateInput.value = today;
  }

  if (monthInput && !monthInput.value) {
    monthInput.value = today.slice(0, 7);
  }
};

const showToast = (message, tone = "info") => {
  const region = $("toast-region");
  const toast = el("div", `toast ${tone}`, message);

  toast.setAttribute("role", "status");
  region.append(toast);

  window.setTimeout(() => {
    toast.classList.add("is-leaving");
    window.setTimeout(() => toast.remove(), 200);
  }, 4200);
};

const readStoredSession = () => {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);

    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw);

    if (
      parsed &&
      typeof parsed.token === "string" &&
      parsed.token &&
      parsed.user &&
      typeof parsed.user.name === "string"
    ) {
      return parsed;
    }
  } catch {
    // Ignore malformed storage and fall back to the login form.
  }

  return null;
};

const saveSession = (token, user) => {
  state.token = token;
  state.user = user;

  try {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ token, user }));
  } catch {
    // The app still works for this tab if storage is unavailable.
  }
};

const clearSession = () => {
  state.token = "";
  state.user = null;

  try {
    window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // Nothing else to clean up.
  }
};

const showAuthView = ({ focusEmail = false } = {}) => {
  $("auth-view").classList.remove("is-hidden");
  $("app-view").classList.add("is-hidden");

  if (focusEmail) {
    window.setTimeout(() => $("login-email").focus(), 0);
  }
};

const showAppView = () => {
  const name = state.user && state.user.name ? state.user.name : "there";
  const email = state.user && state.user.email ? state.user.email : "";

  $("welcome-text").textContent = email
    ? `Signed in as ${name} · ${email}`
    : `Signed in as ${name}`;
  $("auth-view").classList.add("is-hidden");
  $("app-view").classList.remove("is-hidden");
};

const errorMessage = (payload, status) => {
  if (payload && Array.isArray(payload.errors) && payload.errors.length > 0) {
    const details = payload.errors
      .map((item) => item && item.message)
      .filter(Boolean)
      .join(" ");

    if (details) {
      return details;
    }
  }

  if (payload && typeof payload.message === "string" && payload.message) {
    return payload.message;
  }

  return `Request failed with status ${status}`;
};

const request = async (path, { method = "GET", body, auth = true } = {}) => {
  const headers = {};

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (auth && state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }

  const response = await fetch(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  let payload = {};

  try {
    payload = await response.json();
  } catch {
    // The API normally returns JSON, but keep a useful fallback message.
  }

  if (!response.ok) {
    if (response.status === 401 && auth && state.token) {
      clearSession();
      showAuthView({ focusEmail: true });
      showToast("Your session expired. Please log in again.", "error");
    }

    throw new Error(errorMessage(payload, response.status));
  }

  return payload;
};

const setSubmitting = (button, busy, busyText = "Working…") => {
  if (busy) {
    button.dataset.originalLabel = button.textContent;
    button.textContent = busyText;
    button.disabled = true;
    return;
  }

  button.textContent = button.dataset.originalLabel || button.textContent;
  button.disabled = false;
};

const showEmpty = (container, title, copy) => {
  clear(container);

  const empty = el("div", "empty-state");
  empty.append(el("p", "empty-title", title), el("p", "empty-copy", copy));
  container.append(empty);
};

const renderBreakdown = (categories) => {
  const container = $("category-breakdown");
  const items = Array.isArray(categories) ? categories : [];

  if (items.length === 0) {
    showEmpty(
      container,
      "No expenses yet",
      "Add an expense transaction to see where your money is going.",
    );
    return;
  }

  clear(container);

  const fragment = document.createDocumentFragment();

  for (const item of items.slice(0, 6)) {
    const percentage = Number(item.percentage);
    const safePercentage = Number.isFinite(percentage)
      ? Math.max(0, Math.min(100, percentage))
      : 0;
    const row = el("div", "breakdown-item");
    const heading = el("div", "breakdown-row");
    const track = el("div", "breakdown-track");
    const bar = el("div", "breakdown-bar");

    heading.append(
      el("span", "breakdown-name", item.category || "Uncategorized"),
      el(
        "span",
        "breakdown-value",
        `${formatMoney(item.total)} · ${safePercentage.toFixed(2)}%`,
      ),
    );

    bar.style.width = `${safePercentage}%`;
    track.append(bar);
    row.append(heading, track);
    fragment.append(row);
  }

  container.append(fragment);
};

const renderSummary = (summary) => {
  const data = summary || {};
  const balance = Number(data.currentBalance) || 0;
  const balanceElement = $("metric-balance");

  $("metric-income").textContent = formatMoney(data.totalIncome);
  $("metric-expenses").textContent = formatMoney(data.totalExpenses);
  balanceElement.textContent = formatMoney(balance);
  balanceElement.classList.toggle("is-negative", balance < 0);
  $("metric-count").textContent = pluralize(
    Number(data.transactionCount) || 0,
    "transaction",
  );

  renderBreakdown(data.categoryBreakdown);
};

const renderTransactions = (transactions) => {
  const container = $("transactions-list");
  const items = Array.isArray(transactions) ? transactions : [];

  $("transaction-count").textContent = pluralize(items.length, "record");

  if (items.length === 0) {
    showEmpty(
      container,
      "No transactions yet",
      "Add your first income or expense using the form above.",
    );
    return;
  }

  clear(container);

  const fragment = document.createDocumentFragment();

  for (const transaction of items) {
    const row = el("article", "transaction-row");
    const main = el("div", "transaction-main");
    const top = el("div", "transaction-top");
    const side = el("div", "transaction-side");
    const amount = Number(transaction.amount) || 0;
    const isIncome = transaction.type === "income";

    top.append(
      el("strong", "transaction-category", transaction.category || "Uncategorized"),
      el("span", `type-badge ${isIncome ? "income" : "expense"}`, transaction.type),
    );

    main.append(top);

    if (transaction.description) {
      main.append(el("p", "transaction-description", transaction.description));
    }

    main.append(el("p", "transaction-meta", formatDate(transaction.date)));
    side.append(
      el(
        "span",
        `transaction-amount ${isIncome ? "income" : "expense"}`,
        `${isIncome ? "+" : "-"}${formatMoney(amount)}`,
      ),
    );

    const deleteButton = el("button", "icon-button", "Delete");
    deleteButton.type = "button";
    deleteButton.setAttribute(
      "aria-label",
      `Delete ${transaction.category || "uncategorized"} transaction`,
    );
    deleteButton.addEventListener("click", () => {
      deleteTransaction(transaction);
    });
    side.append(deleteButton);

    row.append(main, side);
    fragment.append(row);
  }

  container.append(fragment);
};

const renderBudgets = (payload) => {
  const container = $("budgets-list");
  const budgets = Array.isArray(payload && payload.data) ? payload.data : [];
  const summary = (payload && payload.summary) || {};

  $("budget-totals").textContent = budgets.length
    ? `${formatMoney(summary.totalBudgeted)} budgeted`
    : "No budgets yet";

  if (budgets.length === 0) {
    showEmpty(
      container,
      "No budgets set",
      "Create a monthly limit to track spending against it.",
    );
    return;
  }

  clear(container);

  const fragment = document.createDocumentFragment();

  for (const budget of budgets) {
    const card = el("article", "budget-card");
    const top = el("div", "budget-top");
    const title = el("div", "budget-title");
    const status = budget.status || "on_track";
    const percentUsed = Number(budget.percentUsed) || 0;
    const remaining = Number(budget.remaining) || 0;
    const safePercent = Math.max(0, Math.min(100, percentUsed));
    const statusLabel = STATUS_LABELS[status] || status;
    const numbers = el("div", "budget-numbers");
    const track = el("div", "progress-track");
    const bar = el("div", `progress-bar ${status}`);
    const footer = el("div", "budget-footer");

    title.append(
      el("span", "budget-category", budget.category || "Uncategorized"),
      el("span", "budget-month", formatMonth(budget.month)),
    );
    top.append(title, el("span", `status-badge ${status}`, statusLabel));

    numbers.append(
      el("span", "", `${formatMoney(budget.spent)} spent`),
      el("span", "", `of ${formatMoney(budget.amount)}`),
    );

    bar.style.width = `${safePercent}%`;
    track.append(bar);

    footer.append(
      el("span", "", `${percentUsed}% used`),
      el(
        "span",
        "",
        remaining >= 0
          ? `${formatMoney(remaining)} left`
          : `${formatMoney(Math.abs(remaining))} over`,
      ),
    );

    card.append(top, numbers, track, footer);
    fragment.append(card);
  }

  container.append(fragment);
};

const renderInsights = (insights) => {
  const container = $("insights-content");
  const data = insights || {};
  const analysisWindow = data.analysisWindow || {};
  const tips = Array.isArray(data.tips) ? data.tips : [];
  const suggestions = Array.isArray(data.suggestedBudgets)
    ? data.suggestedBudgets
    : [];

  clear(container);

  const meta = el("div", "insights-meta");
  meta.append(
    el(
      "span",
      "pill",
      `${formatMonth(analysisWindow.from)} – ${formatMonth(analysisWindow.to)}`,
    ),
    el(
      "span",
      "pill",
      pluralize(Number(analysisWindow.activeMonths) || 0, "active month"),
    ),
  );

  if (
    data.totals &&
    data.totals.savingsRate !== null &&
    data.totals.savingsRate !== undefined
  ) {
    meta.append(
      el("span", "pill", `${data.totals.savingsRate}% savings rate`),
    );
  } else {
    meta.append(el("span", "pill", "No income in window"));
  }

  container.append(meta);

  for (const tip of tips) {
    const severity = ["success", "warning", "info"].includes(tip.severity)
      ? tip.severity
      : "info";
    const card = el("article", `tip ${severity}`);
    card.append(
      el("p", "tip-title", tip.title || "Insight"),
      el("p", "tip-message", tip.message || ""),
    );
    container.append(card);
  }

  if (suggestions.length > 0) {
    container.append(el("h3", "subheading", "Suggested budgets"));

    for (const suggestion of suggestions) {
      const card = el("article", "suggestion");
      const top = el("div", "suggestion-top");

      top.append(
        el("span", "suggestion-category", suggestion.category),
        el(
          "span",
          "suggestion-amount",
          `${formatMoney(suggestion.suggestedMonthlyBudget)} / month`,
        ),
      );

      card.append(
        top,
        el("p", "suggestion-reason", suggestion.reason || ""),
      );
      container.append(card);
    }
  }

  if (tips.length === 0 && suggestions.length === 0) {
    const empty = el("div", "empty-state");
    empty.append(
      el("p", "empty-title", "No insights yet"),
      el(
        "p",
        "empty-copy",
        "Add transactions to receive saving tips and budget suggestions.",
      ),
    );
    container.append(empty);
  }

  const note =
    "Rule-based analysis of recent transactions. No external AI service is used.";
  container.append(el("p", "insights-note", note));
};

const loadSummary = async () => {
  const payload = await request("/summary");
  renderSummary(payload.data);
};

const loadTransactions = async () => {
  const payload = await request("/transactions");
  renderTransactions(payload.data);
};

const loadBudgets = async () => {
  const payload = await request("/budgets");
  renderBudgets(payload);
};

const loadInsights = async () => {
  const payload = await request("/insights");
  renderInsights(payload.data);
};

const refreshAll = async ({ quiet = false } = {}) => {
  if (!state.token) {
    return;
  }

  const button = $("refresh-button");
  const originalLabel = button.textContent;

  button.disabled = true;
  button.textContent = "Refreshing…";

  try {
    const results = await Promise.allSettled([
      loadSummary(),
      loadTransactions(),
      loadBudgets(),
      loadInsights(),
    ]);

    if (!state.token) {
      return;
    }

    if (!quiet) {
      const failure = results.find((result) => result.status === "rejected");

      if (failure) {
        showToast(failure.reason.message || "Could not refresh data.", "error");
      }
    }
  } finally {
    button.disabled = false;
    button.textContent = originalLabel;
  }
};

const deleteTransaction = async (transaction) => {
  const confirmed = window.confirm(
    `Delete the ${transaction.category || "uncategorized"} transaction?`,
  );

  if (!confirmed) {
    return;
  }

  try {
    await request(`/transactions/${encodeURIComponent(transaction.id)}`, {
      method: "DELETE",
    });
    showToast("Transaction deleted.", "success");
    await refreshAll({ quiet: true });
  } catch (error) {
    if (state.token) {
      showToast(error.message, "error");
    }
  }
};

const setAuthTab = (selectedTab) => {
  const showLogin = selectedTab === "login";

  $("login-form").classList.toggle("is-hidden", !showLogin);
  $("register-form").classList.toggle("is-hidden", showLogin);
  $("login-tab").classList.toggle("is-active", showLogin);
  $("register-tab").classList.toggle("is-active", !showLogin);
  $("login-tab").setAttribute("aria-selected", String(showLogin));
  $("register-tab").setAttribute("aria-selected", String(!showLogin));
};

const handleLogin = async (event) => {
  event.preventDefault();

  const form = $("login-form");
  const button = form.querySelector('button[type="submit"]');
  const email = $("login-email").value.trim();
  const password = $("login-password").value;

  setSubmitting(button, true, "Logging in…");

  try {
    const payload = await request("/users/login", {
      method: "POST",
      auth: false,
      body: { email, password },
    });

    saveSession(payload.data.token, payload.data.user);
    form.reset();
    showAppView();
    showToast(`Welcome back, ${payload.data.user.name}.`, "success");
    await refreshAll({ quiet: true });
  } catch (error) {
    showToast(error.message, "error");
  } finally {
    setSubmitting(button, false);
  }
};

const handleRegister = async (event) => {
  event.preventDefault();

  const form = $("register-form");
  const button = form.querySelector('button[type="submit"]');
  const name = $("register-name").value.trim();
  const email = $("register-email").value.trim();
  const password = $("register-password").value;

  setSubmitting(button, true, "Creating account…");

  try {
    await request("/users", {
      method: "POST",
      auth: false,
      body: { name, email, password },
    });

    const payload = await request("/users/login", {
      method: "POST",
      auth: false,
      body: { email, password },
    });

    saveSession(payload.data.token, payload.data.user);
    form.reset();
    showAppView();
    showToast(`Account created. Welcome, ${payload.data.user.name}.`, "success");
    await refreshAll({ quiet: true });
  } catch (error) {
    showToast(error.message, "error");
  } finally {
    setSubmitting(button, false);
  }
};

const handleCreateTransaction = async (event) => {
  event.preventDefault();

  const form = $("transaction-form");
  const button = form.querySelector('button[type="submit"]');
  const amount = Number($("transaction-amount").value);
  const category = $("transaction-category").value.trim();

  if (!Number.isFinite(amount) || amount <= 0) {
    showToast("Enter an amount greater than zero.", "error");
    return;
  }

  if (!category) {
    showToast("Enter a category.", "error");
    return;
  }

  setSubmitting(button, true, "Adding…");

  try {
    await request("/transactions", {
      method: "POST",
      body: {
        type: $("transaction-type").value,
        amount,
        category,
        description: $("transaction-description").value.trim(),
        date: $("transaction-date").value,
      },
    });

    form.reset();
    setDefaultFormValues();
    showToast("Transaction added.", "success");
    await refreshAll({ quiet: true });
  } catch (error) {
    if (state.token) {
      showToast(error.message, "error");
    }
  } finally {
    setSubmitting(button, false);
  }
};

const handleCreateBudget = async (event) => {
  event.preventDefault();

  const form = $("budget-form");
  const button = form.querySelector('button[type="submit"]');
  const amount = Number($("budget-amount").value);
  const category = $("budget-category").value.trim();

  if (!Number.isFinite(amount) || amount <= 0) {
    showToast("Enter a budget amount greater than zero.", "error");
    return;
  }

  if (!category) {
    showToast("Enter a category.", "error");
    return;
  }

  setSubmitting(button, true, "Saving…");

  try {
    await request("/budgets", {
      method: "POST",
      body: {
        category,
        amount,
        month: $("budget-month").value,
      },
    });

    form.reset();
    setDefaultFormValues();
    showToast("Budget saved.", "success");
    await refreshAll({ quiet: true });
  } catch (error) {
    if (state.token) {
      showToast(error.message, "error");
    }
  } finally {
    setSubmitting(button, false);
  }
};

const bindEvents = () => {
  for (const tab of document.querySelectorAll("[data-auth-tab]")) {
    tab.addEventListener("click", () => {
      setAuthTab(tab.dataset.authTab);
    });
  }

  $("login-form").addEventListener("submit", handleLogin);
  $("register-form").addEventListener("submit", handleRegister);
  $("transaction-form").addEventListener("submit", handleCreateTransaction);
  $("budget-form").addEventListener("submit", handleCreateBudget);

  $("refresh-button").addEventListener("click", () => {
    refreshAll();
  });

  $("logout-button").addEventListener("click", () => {
    clearSession();
    showAuthView({ focusEmail: true });
    showToast("You have been logged out.", "success");
  });
};

const init = () => {
  setDefaultFormValues();
  bindEvents();

  const stored = readStoredSession();

  if (stored) {
    state.token = stored.token;
    state.user = stored.user;
    showAppView();
    refreshAll({ quiet: true });
  } else {
    showAuthView();
  }
};

init();
