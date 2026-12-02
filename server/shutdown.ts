/** A stop that has not finished by then is cut short, so a stuck stream cannot hold the container. */
export const FORCED_EXIT_AFTER_MS = 5000;
const CLEAN_EXIT = 0;
const FAILED_EXIT = 1;

export interface ShutdownDependencies {
  /** Stops accepting connections; `done` runs once the open ones ended. */
  readonly closeServer: (done: () => void) => void;
  /** How to end each open event stream, which would otherwise hold the server open. */
  readonly openStreams: ReadonlySet<() => void>;
  readonly closeDatabase: () => void;
  readonly exit: (status: number) => void;
  readonly after: (ms: number, run: () => void) => void;
  readonly log: (line: string) => void;
}

/** Closes streams, then server and database; exits 1 when that takes over FORCED_EXIT_AFTER_MS. */
export function createShutdown({
  closeServer,
  openStreams,
  closeDatabase,
  exit,
  after,
  log,
}: ShutdownDependencies): () => void {
  let started = false;
  return () => {
    if (started) return;
    started = true;
    closeServer(() => {
      closeDatabase();
      exit(CLEAN_EXIT);
    });
    for (const end of [...openStreams]) end();
    after(FORCED_EXIT_AFTER_MS, () => {
      log(`shutdown took over ${FORCED_EXIT_AFTER_MS} ms; forcing exit`);
      exit(FAILED_EXIT);
    });
  };
}

interface CrashEvents {
  on(
    event: "uncaughtException" | "unhandledRejection",
    listener: (reason: unknown) => void,
  ): unknown;
}

/** A failure nothing handled leaves the process in an unknown state: log it and exit 1. */
export function installCrashHandlers(
  events: CrashEvents,
  logError: (line: string) => void,
  exit: (status: number) => void,
): void {
  for (const event of ["uncaughtException", "unhandledRejection"] as const) {
    events.on(event, (reason) => {
      const text = reason instanceof Error ? reason.message : String(reason);
      logError(`${event}: ${text}`);
      exit(FAILED_EXIT);
    });
  }
}
