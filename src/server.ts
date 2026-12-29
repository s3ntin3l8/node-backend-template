import { existsSync } from "node:fs";
import { buildApp } from "./app.js";

async function start() {
  // LOG_LEVEL and TRUST_PROXY are read before the env plugin loads .env.
  if (existsSync(".env")) process.loadEnvFile(".env");

  const app = await buildApp();

  // Close the server (and DB via the onClose hook) on termination signals.
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, async () => {
      app.log.info(`Received ${signal}, shutting down gracefully`);
      try {
        await app.close();
        process.exit(0);
      } catch (err) {
        app.log.error(err);
        process.exit(1);
      }
    });
  }

  try {
    const address = await app.listen({
      port: app.config.PORT,
      host: "0.0.0.0",
    });
    app.log.info(`Server listening at ${address}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

start().catch((err) => {
  // buildApp() failed (bad config, failed migration): there is no app.log yet.
  console.error(err);
  process.exit(1);
});
