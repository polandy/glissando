import { describe, expect, it } from "vitest";
import { buildLiteralIndex } from "./magic-string-index.ts";

const SHARED = "shared-value";

describe("literal index", () => {
  const index = buildLiteralIndex([
    { path: "/repo/src/a.ts", code: `const a = "${SHARED}"; const b = "${SHARED}";` },
    { path: "/repo/src/b.ts", code: `import x from "./path-a"; f("${SHARED}");` },
    {
      path: "/repo/src/c.svelte",
      code: `<script lang="ts">import y from "./path-a";</script><p title={"${SHARED}"}></p>`,
    },
    { path: "/repo/src/d.ts", code: `import z from "./path-a"; export const KIND = "${SHARED}";` },
  ]);

  it("counts the other files a literal occurs in, Svelte files included", () => {
    expect(index.otherFileCount(SHARED, "/repo/src/a.ts")).toBe(2);
    expect(index.otherFileCount(SHARED, "/repo/src/c.svelte")).toBe(2);
  });

  it("counts a file not on disk against every file that has the literal", () => {
    expect(index.otherFileCount(SHARED, "/repo/src/new.ts")).toBe(3);
  });

  it("skips what the rule ignores, such as import paths and exported constants", () => {
    expect(index.otherFileCount("./path-a", "/repo/src/new.ts")).toBe(0);
    expect(index.otherFileCount(SHARED, "/repo/src/d.ts")).toBe(3);
  });
});
