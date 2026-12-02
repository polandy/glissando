import { describe, expect, it } from "vitest";
import { apiMismatch } from "./library-api-version";

const client = { version: 3, oldestServer: 2 };

describe("apiMismatch", () => {
  it.each([
    [{ apiVersion: 2, minClient: 3 }, undefined],
    [{ apiVersion: 5, minClient: 1 }, undefined],
    [{ apiVersion: 5, minClient: 4 }, "clientTooOld"],
    [{ apiVersion: 1, minClient: 1 }, "serverTooOld"],
  ])("judges %j as %s", (server, expected) => {
    expect(apiMismatch(server, client)).toBe(expected);
  });
});
