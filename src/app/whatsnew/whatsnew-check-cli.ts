// Reads whatsnew.md, CHANGELOG.md and the manifest of the current directory and prints each broken rule.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import process from "node:process";
import { checkWhatsNew, type CheckInput } from "./whatsnew-rules.ts";

const WHATSNEW = "whatsnew.md";
const CHANGELOG = "CHANGELOG.md";
const MANIFEST = ".release-please-manifest.json";
const ROOT_PACKAGE = ".";
const USAGE = "usage: scripts/whatsnew-check.sh [--base <ref>]";
const SKILL_HINT = "see .claude/skills/whatsnew/SKILL.md";
const BASE_FLAG = "--base";
const UTF8 = "utf8" as const;
const GIT_SHOW = "show" as const;
const GIT_CHECKED_OUT = "HEAD" as const;

function fail(message: string, fix: string, code: number): never {
  console.log(`FAIL ${message}`);
  console.log(`  fix: ${fix}`);
  process.exit(code);
}

function releasedVersion(manifest: string, where: string): string {
  const version: unknown = (JSON.parse(manifest) as Record<string, unknown>)[ROOT_PACKAGE]; // cast: JSON object
  if (typeof version !== "string")
    fail(`${where} has no "${ROOT_PACKAGE}" version`, "restore the manifest", 1);
  return version;
}

function gitShow(ref: string, path: string): string | null {
  try {
    return execFileSync("git", [GIT_SHOW, `${ref}:${path}`], {
      encoding: UTF8,
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return null; // the base has no such file
  }
}

function readBase(ref: string): NonNullable<CheckInput["base"]> {
  try {
    execFileSync("git", ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`], {
      encoding: UTF8,
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    fail(`--base ${ref} is no commit`, USAGE, 2);
  }
  const fork = mergeBase(ref);
  const manifest = gitShow(fork, MANIFEST);
  if (manifest === null) fail(`${ref} has no ${MANIFEST}`, USAGE, 2);
  return {
    ref,
    whatsnew: gitShow(fork, WHATSNEW),
    released: releasedVersion(manifest, `${ref}:${MANIFEST}`),
  };
}

// R5 compares with where this branch left the base, so a release on the base since is no deletion.
function mergeBase(ref: string): string {
  try {
    return execFileSync("git", ["merge-base", GIT_CHECKED_OUT, ref], {
      encoding: UTF8,
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    fail(`--base ${ref} shares no history with HEAD`, USAGE, 2);
  }
}

const args = process.argv.slice(2);
let base: CheckInput["base"];
if (args[0] === BASE_FLAG && args[1] && args.length === 2) base = readBase(args[1]);
else if (args.length > 0) fail(`unknown arguments: ${args.join(" ")}`, USAGE, 2);

for (const path of [WHATSNEW, CHANGELOG, MANIFEST]) {
  if (!existsSync(path)) fail(`${path} is missing`, `restore ${path}; ${SKILL_HINT}`, 1);
}
const failures = checkWhatsNew({
  whatsnew: readFileSync(WHATSNEW, UTF8),
  changelog: readFileSync(CHANGELOG, UTF8),
  released: releasedVersion(readFileSync(MANIFEST, UTF8), MANIFEST),
  ...(base ? { base } : {}),
});
for (const f of failures) {
  console.log(`FAIL ${f.rule} ${f.message}`);
  console.log(`  fix: ${f.fix}`);
}
process.exit(failures.length === 0 ? 0 : 1);
