import { randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { join } from "node:path";
import process from "node:process";
import { DatabaseSync } from "node:sqlite";
import { InvalidLibraryConfigError, parseLibraryConfig } from "./config";
import { createLibraryHandler } from "./library-handler";
import { openSqliteRepository } from "./sqlite-repository";
import { serve, type Handlers } from "./serve";
import type { Repeat } from "./tv/event-stream";
import { createShutdown, installCrashHandlers } from "./shutdown";
import { createTvHub } from "./tv/tv-hub";
import { createTvHandler } from "./tv/tv-routes";

/** Composition root: the library on SQLite on loopback behind Caddy, TV sessions in memory. */

const LOOPBACK = "127.0.0.1";
const DATABASE_FILE = "library.sqlite";
const LOG_PREFIX = "glissando-library:";
const SHUTDOWN_SIGNALS = ["SIGTERM", "SIGINT"] as const;
const FAILED_START = 1;
const HEALTH_QUERY = "SELECT 1";

const log = (line: string) => process.stdout.write(`${LOG_PREFIX} ${line}\n`);

const logError = (line: string) => process.stderr.write(`${LOG_PREFIX} ${line}\n`);

const repeatEvery: Repeat = (everyMs, action) => {
  const timer = setInterval(action, everyMs);
  return () => clearInterval(timer);
};

function start(): void {
  const config = parseLibraryConfig(process.env);
  const database = new DatabaseSync(join(config.dataDir, DATABASE_FILE));
  const repository = openSqliteRepository(database, log);
  const now = () => Date.now();
  const isHealthy = () => {
    try {
      database.prepare(HEALTH_QUERY).get();
      return true;
    } catch (error) {
      logError(`health check failed: ${String(error)}`);
      return false;
    }
  };
  const handlers: Handlers = {
    library: createLibraryHandler({ repository, now, newId: randomUUID, randomBytes, log }),
    tv: createTvHandler({ repository, hub: createTvHub({ now, randomBytes }), now, log }),
    openStreams: new Set(),
    isHealthy,
  };
  const dependencies = { repeatEvery, logError, log };
  const server = createServer(
    (request, response) => void serve(handlers, dependencies, request, response),
  );
  server.listen(config.port, LOOPBACK, () => log(`listening on ${LOOPBACK}:${config.port}`));
  const shutdown = createShutdown({
    closeServer: (done) => server.close(done),
    openStreams: handlers.openStreams,
    closeDatabase: () => database.close(),
    exit: (status) => process.exit(status),
    after: (ms, run) => setTimeout(run, ms),
    log,
  });
  for (const signal of SHUTDOWN_SIGNALS) process.on(signal, shutdown);
}

installCrashHandlers(process, logError, (status) => process.exit(status));

try {
  start();
} catch (error) {
  if (error instanceof InvalidLibraryConfigError) {
    process.stderr.write(`${LOG_PREFIX} ${error.message}\n`);
    process.exit(FAILED_START);
  }
  throw error;
}
