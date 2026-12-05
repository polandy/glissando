// Fails when eslint-suppressions.json holds more than the base branch's: the baseline only shrinks.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const BASELINE_FILE = "eslint-suppressions.json";

type Baseline = Record<string, Record<string, { count: number }>>;

export function findGrowth(base: Baseline, head: Baseline): string[] {
  const grown: string[] = [];
  for (const [file, rules] of Object.entries(head)) {
    for (const [rule, { count }] of Object.entries(rules)) {
      const before = base[file]?.[rule]?.count ?? 0;
      if (count > before) grown.push(`${file} ${rule}: ${before} -> ${count}`);
    }
  }
  return grown;
}

function main(baseRef: string): number {
  let base: Baseline;
  try {
    base = JSON.parse(
      execFileSync("git", ["show", `${baseRef}:${BASELINE_FILE}`], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }),
    );
  } catch {
    console.log(`skipped: no ${BASELINE_FILE} on ${baseRef}`);
    return 0;
  }
  const grown = findGrowth(base, JSON.parse(readFileSync(BASELINE_FILE, "utf8")));
  if (grown.length === 0) return 0;
  console.log(
    `FAIL ${BASELINE_FILE} grew; fix the new findings (a type guard, or a \`// cast: <reason>\` comment) instead of baselining them:`,
  );
  for (const line of grown) console.log(`  ${line}`);
  return 1;
}

if (import.meta.main) process.exitCode = main(process.argv[2] ?? "origin/main");
