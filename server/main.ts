import { randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { join } from "node:path";
import process from "node:process";
import { DatabaseSync } from "node:sqlite";
import { backupLibrary } from "./backup";
import {
  InvalidLibraryConfigError,
  MUSIC_DIRECTORY,
  parseDataDir,
  parseLibraryConfig,
  PICTURES_DIRECTORY,
} from "./config";
import { createLibraryHandler } from "./library-handler";
import { startLinkCopyCleanup } from "./link-copy-cleanup";
import { openFsMusicFileStore } from "./music-files";
import { openFsPictureFileStore } from "./picture-files";
import { openSqliteRepository } from "./sqlite-repository";
import { serve, type Handlers } from "./serve";
import type { Repeat } from "./tv/event-stream";
import { createShutdown, installCrashHandlers } from "./shutdown";
import { createTvHub } from "./tv/tv-hub";
import { createTvHandler } from "./tv/tv-routes";

/** Composition root: the library on SQLite on loopback behind Caddy, TV sessions in memory. */

const LOOPBACK = "127.0.0.1";
const DATABASE_FILE = "library.sqlite";
const BACKUP_SUFFIX = ".pre-v4";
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

const BACKUP_COMMAND = "backup";
const BAD_USAGE = 2;

/** `backup <file>` copies the library while the service keeps running, then exits. */
function backup(target: string | undefined): void {
  if (target === undefined) {
    logError(`usage: ${BACKUP_COMMAND} <new file>`);
    process.exit(BAD_USAGE);
  }
  const dataDir = parseDataDir(process.env);
  const database = new DatabaseSync(join(dataDir, DATABASE_FILE));
  try {
    backupLibrary(database, dataDir, target);
  } finally {
    database.close();
  }
  log(`backed up to ${target}`);
}

async function start(): Promise<void> {
  const config = parseLibraryConfig(process.env);
  const database = new DatabaseSync(join(config.dataDir, DATABASE_FILE));
  const now = () => Date.now();
  const musicDirectory = join(config.dataDir, MUSIC_DIRECTORY);
  const repository = openSqliteRepository(database, log, {
    musicDirectory,
    now,
    backupPath: join(config.dataDir, `${DATABASE_FILE}${BACKUP_SUFFIX}`),
  });
  const musicFiles = await openFsMusicFileStore(musicDirectory);
  const picturesDirectory = join(config.dataDir, PICTURES_DIRECTORY);
  const pictureFiles = await openFsPictureFileStore(picturesDirectory);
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
    library: createLibraryHandler({
      repository,
      musicFiles,
      pictureFiles,
      now,
      newId: randomUUID,
      randomBytes,
      log,
    }),
    tv: createTvHandler({
      repository,
      musicFiles,
      pictureFiles,
      hub: createTvHub({ now, randomBytes }),
      now,
      log,
    }),
    openStreams: new Set(),
    isHealthy,
  };
  const dependencies = { repeatEvery, logError, log };
  const server = createServer(
    (request, response) => void serve(handlers, dependencies, request, response),
  );
  server.listen(config.port, LOOPBACK, () => {
    log(`listening on ${LOOPBACK}:${config.port}`);
    startLinkCopyCleanup({
      repository,
      pictureFiles,
      picturesDirectory,
      now,
      repeatEvery,
      log,
      logError,
    });
  });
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

const [command, argument] = process.argv.slice(2);

function failStart(error: unknown): never {
  if (error instanceof InvalidLibraryConfigError) {
    process.stderr.write(`${LOG_PREFIX} ${error.message}\n`);
    process.exit(FAILED_START);
  }
  throw error;
}

if (command === BACKUP_COMMAND) {
  try {
    backup(argument);
  } catch (error) {
    failStart(error);
  }
} else {
  start().catch(failStart);
}
