const { test } = require("node:test");
const assert = require("node:assert/strict");

const { api } = require("./helpers/app");

test("GET /health reports that the API is running", async () => {
  const response = await api.get("/health");

  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
  assert.equal(
    response.body.message,
    "FinEdge Personal Finance API is running",
  );
  assert.equal(typeof response.body.data.uptimeSeconds, "number");
  assert.ok(response.body.data.timestamp);
});

test("GET / serves the browser test UI", async () => {
  const response = await api.get("/");

  assert.equal(response.status, 200);
  assert.match(response.headers["content-type"], /text\/html/);
  assert.match(response.text, /<title>FinEdge/);
  assert.match(response.text, /src="\/app\.js"/);
});

test("browser UI assets are served", async () => {
  const [stylesResponse, scriptResponse] = await Promise.all([
    api.get("/styles.css"),
    api.get("/app.js"),
  ]);

  assert.equal(stylesResponse.status, 200);
  assert.match(stylesResponse.headers["content-type"], /text\/css/);
  assert.equal(scriptResponse.status, 200);
  assert.match(scriptResponse.headers["content-type"], /javascript/);
  assert.match(scriptResponse.text, /refreshAll/);
});

test("unknown routes return a consistent 404 response", async () => {
  const response = await api.get("/does-not-exist");

  assert.equal(response.status, 404);
  assert.equal(response.body.success, false);
  assert.equal(response.body.message, "Route GET /does-not-exist not found");
});

test("CORS headers allow a frontend origin", async () => {
  const response = await api
    .get("/health")
    .set("Origin", "http://localhost:5173");

  assert.equal(response.status, 200);
  assert.equal(response.headers["access-control-allow-origin"], "*");
});

test("CORS preflight requests are handled", async () => {
  const response = await api
    .options("/transactions")
    .set("Origin", "http://localhost:5173")
    .set("Access-Control-Request-Method", "POST")
    .set("Access-Control-Request-Headers", "Content-Type, Authorization");

  assert.equal(response.status, 204);
  assert.ok(response.headers["access-control-allow-methods"].includes("POST"));
  assert.ok(
    response.headers["access-control-allow-headers"].includes("Authorization"),
  );
});
