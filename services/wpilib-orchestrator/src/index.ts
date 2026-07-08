/** Orchestrator entry point. */

import { config } from "./config.js";
import { log } from "./logger.js";
import { preflight, stopAllManaged } from "./docker.js";
import { sweep } from "./sessions.js";
import { createServer } from "./server.js";

async function main(): Promise<void> {
  log.info("starting wpilib-orchestrator", {
    port: config.port,
    image: config.image,
    maxContainers: config.maxContainers,
    idleTimeoutMs: config.idleTimeoutMs,
  });

  try {
    await preflight();
  } catch (err) {
    log.error("preflight failed — is Docker running and the image built?", { err: String(err) });
    process.exit(1);
  }

  // Clean up any containers left over from a previous run (labelled by us).
  await stopAllManaged().catch((err) => log.warn("startup cleanup failed", { err: String(err) }));

  const server = createServer();
  server.listen(config.port, config.host, () => {
    log.info("listening", { url: `http://${config.host}:${config.port}` });
  });

  const sweeper = setInterval(() => {
    sweep().catch((err) => log.warn("sweep failed", { err: String(err) }));
  }, config.sweepIntervalMs);

  async function shutdown(signal: string): Promise<void> {
    log.info("shutting down", { signal });
    clearInterval(sweeper);
    server.close();
    await stopAllManaged().catch(() => {});
    process.exit(0);
  }
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

void main();
