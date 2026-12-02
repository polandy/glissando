import { describe, expect, it } from "vitest";
import {
  createShutdown,
  FORCED_EXIT_AFTER_MS,
  installCrashHandlers,
  type ShutdownDependencies,
} from "./shutdown";

function shutdownHarness() {
  const exits: number[] = [];
  const lines: string[] = [];
  const timers: { ms: number; run: () => void }[] = [];
  const closedServerCallbacks: (() => void)[] = [];
  const streams = { ended: 0 };
  const databaseClosed = { count: 0 };
  const dependencies: ShutdownDependencies = {
    closeServer: (done) => closedServerCallbacks.push(done),
    openStreams: new Set([() => (streams.ended += 1), () => (streams.ended += 1)]),
    closeDatabase: () => (databaseClosed.count += 1),
    exit: (status) => exits.push(status),
    after: (ms, run) => timers.push({ ms, run }),
    log: (line) => lines.push(line),
  };
  return {
    shutdown: createShutdown(dependencies),
    exits,
    lines,
    timers,
    closedServerCallbacks,
    streams,
    databaseClosed,
  };
}

describe("shutdown", () => {
  it("ends every open stream, then closes the database and exits 0 once the server closed", () => {
    const h = shutdownHarness();
    h.shutdown();
    expect(h.streams.ended).toBe(2);
    expect(h.exits).toEqual([]);
    h.closedServerCallbacks[0]?.();
    expect([h.databaseClosed.count, h.exits]).toEqual([1, [0]]);
  });

  it("forces exit 1 after FORCED_EXIT_AFTER_MS when the server never closes", () => {
    const h = shutdownHarness();
    h.shutdown();
    expect(h.timers.map((timer) => timer.ms)).toEqual([FORCED_EXIT_AFTER_MS]);
    expect(h.exits).toEqual([]);
    h.timers[0]?.run();
    expect(h.exits).toEqual([1]);
    expect(h.lines.join("\n")).toContain("forcing exit");
  });

  it("runs once, however many signals arrive", () => {
    const h = shutdownHarness();
    h.shutdown();
    h.shutdown();
    expect([h.closedServerCallbacks.length, h.timers.length]).toEqual([1, 1]);
  });
});

describe("crash handlers", () => {
  it.each(["uncaughtException", "unhandledRejection"] as const)("log %s and exit 1", (event) => {
    const listeners = new Map<string, (reason: unknown) => void>();
    const lines: string[] = [];
    const exits: number[] = [];
    installCrashHandlers(
      { on: (name, listener) => listeners.set(name, listener) },
      (line) => lines.push(line),
      (status) => exits.push(status),
    );
    listeners.get(event)?.(new Error("boom"));
    expect(lines).toEqual([`${event}: boom`]);
    expect(exits).toEqual([1]);
  });
});
