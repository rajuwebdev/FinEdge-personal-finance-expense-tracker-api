// src/config/env.js loads .env and validates environment variables.
const env = require("./src/config/env");
const app = require("./src/app");

const server = app.listen(env.port, () => {
  console.log(
    `FinEdge API running on port ${env.port} (${env.nodeEnv} environment)`,
  );
});

// Close the HTTP server cleanly when the process is stopped with Ctrl+C or
// by a platform such as Render/Railway.
const shutdown = (signal) => {
  console.log(`\n${signal} received. Closing the server...`);

  server.close(() => {
    console.log("Server closed.");
    process.exit(0);
  });
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
