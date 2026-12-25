import { describe, expect, it } from "vitest";
import { createMemoryStorage } from "../testing/memory-storage";
import { createStorageCutOffImports } from "./cut-off-imports";

const KEY = "glissando.cutOffImports";
const CUT_OFF = { expected: 80, arrived: 68, startedAt: "2026-10-08T12:00:00.000Z" };

function memoryOver(storage = createMemoryStorage()) {
  const logged: unknown[] = [];
  const cutOffImports = createStorageCutOffImports(storage, (error) => logged.push(error));
  return { storage, logged, cutOffImports };
}

describe("createStorageCutOffImports", () => {
  it("remembers a cut-off import across instances, under its slideshow", () => {
    const { storage, cutOffImports } = memoryOver();

    cutOffImports.remember("show", CUT_OFF);

    expect(memoryOver(storage).cutOffImports.missingFrom("show")).toBe(12);
    expect(memoryOver(storage).cutOffImports.missingFrom("other")).toBe(0);
    expect(JSON.parse(storage.getItem(KEY) ?? "")).toEqual({ show: CUT_OFF });
  });

  it("forgets one slideshow's and keeps the others'", () => {
    const { storage, cutOffImports } = memoryOver();
    cutOffImports.remember("show", CUT_OFF);
    cutOffImports.remember("other", CUT_OFF);

    cutOffImports.forget("show");

    expect(memoryOver(storage).cutOffImports.missingFrom("show")).toBe(0);
    expect(memoryOver(storage).cutOffImports.missingFrom("other")).toBe(12);
  });

  it("drops an import that misses no picture", () => {
    const { storage, cutOffImports } = memoryOver();

    cutOffImports.remember("show", { ...CUT_OFF, arrived: CUT_OFF.expected });

    expect(cutOffImports.missingFrom("show")).toBe(0);
    expect(storage.getItem(KEY)).toBeNull();
  });

  it.each(["not json", "[1]", "null", '{"show":{"expected":"3","arrived":1,"startedAt":"x"}}'])(
    "reads a broken value as empty: %s",
    (stored) => {
      const { cutOffImports, logged } = memoryOver(createMemoryStorage({ [KEY]: stored }));

      expect(cutOffImports.missingFrom("show")).toBe(0);
      expect(logged).toHaveLength(1);

      cutOffImports.remember("show", CUT_OFF);
      expect(cutOffImports.missingFrom("show")).toBe(12);
    },
  );

  it("logs a refused write and remembers nothing", () => {
    const refusal = new Error("the storage is full");
    const { cutOffImports, logged } = memoryOver({
      getItem: () => null,
      setItem: () => {
        throw refusal;
      },
    });

    cutOffImports.remember("show", CUT_OFF);

    expect(cutOffImports.missingFrom("show")).toBe(0);
    expect(logged).toEqual([refusal]);
  });

  it("tells its followers of every change until they leave", () => {
    const { cutOffImports } = memoryOver();
    const seen: number[] = [];
    const leave = cutOffImports.subscribe(() => seen.push(cutOffImports.missingFrom("show")));

    cutOffImports.remember("show", CUT_OFF);
    cutOffImports.forget("show");
    leave();
    cutOffImports.remember("show", CUT_OFF);

    expect(seen).toEqual([0, 12, 0]);
  });
});
