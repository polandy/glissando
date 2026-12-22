// Fails when eslint-suppressions.json holds more than the base branch's: the baseline only shrinks.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import process from "node:process";
import { findGrowth, type Baseline } from "./baseline-growth.ts";

const BASELINE_FILE = "eslint-suppressions.json";
const baseRef = process.argv[2] ?? "origin/main";

let base: Baseline;
try {
  const text = execFileSync("git", ["show", `${baseRef}:${BASELINE_FILE}`], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  base = JSON.parse(text);
} catch {
  console.log(`skipped: no ${BASELINE_FILE} on ${baseRef}`);
  process.exit(0);
}
const grown = findGrowth(base, JSON.parse(readFileSync(BASELINE_FILE, "utf8")));
if (grown.length > 0) {
  console.log(
    `FAIL ${BASELINE_FILE} grew; fix the new findings (a type guard, a named constant, or a \`// cast: <reason>\` comment) instead of baselining them:`,
  );
  for (const line of grown) console.log(`  ${line}`);
  process.exit(1);
}
