// Rules R1 to R5 of docs/dev/app/WHATSNEW.md on the tree's texts; pure, the CLI reads the files.
import {
  compareVersions,
  parseWhatsNew,
  type WhatsNewFile,
  type WhatsNewSection,
} from "./whatsnew-file.ts";

export interface CheckInput {
  readonly whatsnew: string;
  readonly changelog: string;
  /** The released version, from .release-please-manifest.json. */
  readonly released: string;
  /** The base of a pull request, for R5; its whatsnew.md is null where it has none. */
  readonly base?: {
    readonly ref: string;
    readonly whatsnew: string | null;
    readonly released: string;
  };
}

export interface Failure {
  readonly rule: "R1" | "R2" | "R3" | "R4" | "R5";
  readonly message: string;
  readonly fix: string;
}

const HEADER_LABEL = "header" as const;
const SKILL = ".claude/skills/whatsnew/SKILL.md";
const FEATURE_FIX = `correct it as ${SKILL} says (/whatsnew feature)`;
const RELEASE_FIX = `run /whatsnew release (${SKILL}): the text goes to main in a docs(whatsnew) PR`;
const CHANGELOG_RELEASE = /^##+ \[?(\d+\.\d+\.\d+)\]?/;
const FEATURES_HEADING = /^### Features\s*$/;

export function checkWhatsNew(input: CheckInput): Failure[] {
  const parsed = parseWhatsNew(input.whatsnew);
  if (!parsed.ok) {
    return parsed.problems.map((p) => ({
      rule: "R1",
      message: `whatsnew.md:${p.line} ${p.version ?? HEADER_LABEL}: ${p.message}`,
      fix: FEATURE_FIX,
    }));
  }
  const releases = changelogReleases(input.changelog);
  return [
    ...order(parsed.file, input.released),
    ...releasedInChangelog(parsed.file, input.released, releases),
    ...featuresHaveText(parsed.file, input.released, releases),
    ...(input.base ? releasedTextFrozen(parsed.file, input.base) : []),
  ];
}

/** Each release of the changelog, and whether it lists Features. */
function changelogReleases(changelog: string): Map<string, boolean> {
  const releases = new Map<string, boolean>();
  let current: string | null = null;
  for (const line of changelog.split(/\r?\n/)) {
    const heading = CHANGELOG_RELEASE.exec(line);
    if (heading?.[1] && !line.startsWith("### ")) {
      current = heading[1];
      releases.set(current, false);
    } else if (current !== null && FEATURES_HEADING.test(line)) releases.set(current, true);
  }
  return releases;
}

function order(file: WhatsNewFile, released: string): Failure[] {
  const failures: Failure[] = [];
  file.sections.forEach((section, i) => {
    const newer = file.sections[i - 1];
    if (newer && compareVersions(newer.version, section.version) <= 0) {
      failures.push({
        rule: "R2",
        message: `${section.version}: sections run newest first, but ${section.version} stands below ${newer.version}`,
        fix: FEATURE_FIX,
      });
    }
  });
  const pending = file.sections
    .filter((s) => compareVersions(s.version, released) > 0)
    .map((s) => s.version);
  if (pending.length > 1) {
    failures.push({
      rule: "R2",
      message: `${pending.join(", ")}: only one section may stand above the released version ${released}, the pending one`,
      fix: `fold them into one pending section; ${FEATURE_FIX}`,
    });
  } else if (pending[0] && !nextVersions(released).includes(pending[0])) {
    failures.push({
      rule: "R2",
      message: `${pending[0]}: the pending section is the next release after ${released}: ${nextVersions(released).join(", ")}`,
      fix: `give it the version of the next release; ${FEATURE_FIX}`,
    });
  }
  return failures;
}

/** The versions release-please can cut after `released`: one patch, minor or major step. */
function nextVersions(released: string): string[] {
  const [major = 0, minor = 0, patch = 0] = released.split(".").map(Number);
  return [`${major}.${minor}.${patch + 1}`, `${major}.${minor + 1}.0`, `${major + 1}.0.0`];
}

function releasedInChangelog(
  file: WhatsNewFile,
  released: string,
  releases: Map<string, boolean>,
): Failure[] {
  return file.sections
    .filter((s) => compareVersions(s.version, released) <= 0 && !releases.has(s.version))
    .map((s) => ({
      rule: "R3",
      message: `${s.version}: whatsnew.md has a section for ${s.version}, which CHANGELOG.md does not release`,
      fix: `give the section the version that was released; ${RELEASE_FIX}`,
    }));
}

function featuresHaveText(
  file: WhatsNewFile,
  released: string,
  releases: Map<string, boolean>,
): Failure[] {
  if (compareVersions(released, file.since) < 0 || releases.get(released) !== true) return [];
  if (file.sections.some((s) => s.version === released)) return [];
  return [
    {
      rule: "R4",
      message: `${released}: CHANGELOG.md lists Features for ${released}, but whatsnew.md has no section ## ${released}`,
      fix: `write ## ${released} with points or "nothing visible: <reason>"; ${RELEASE_FIX}`,
    },
  ];
}

function releasedTextFrozen(file: WhatsNewFile, base: NonNullable<CheckInput["base"]>): Failure[] {
  if (base.whatsnew === null) return [];
  const parsedBase = parseWhatsNew(base.whatsnew);
  if (!parsedBase.ok) {
    return [
      {
        rule: "R5",
        message: `whatsnew.md of ${base.ref} does not parse, so its released texts cannot be compared`,
        fix: `merge ${base.ref} again; a broken base is fixed on main first`,
      },
    ];
  }
  const head = new Map(file.sections.map((s) => [s.version, s]));
  const baseSections = parsedBase.file.sections;
  const failures: Failure[] = [];
  baseSections.forEach((section, i) => {
    if (compareVersions(section.version, base.released) > 0) return;
    const now = head.get(section.version);
    const frozenFix = `restore ## ${section.version} as on ${base.ref}; a correction is a new point in the pending section (/whatsnew feature, ${SKILL})`;
    if (now === undefined) {
      if (baseSections.slice(i + 1).some((older) => head.has(older.version))) {
        failures.push({
          rule: "R5",
          message: `${section.version}: the released text was deleted, but only the oldest sections may go`,
          fix: frozenFix,
        });
      }
    } else if (content(now) !== content(section)) {
      failures.push({
        rule: "R5",
        message: `${section.version}: the released text changed against ${base.ref}`,
        fix: frozenFix,
      });
    }
  });
  return failures;
}

function content(section: WhatsNewSection): string {
  return JSON.stringify({ ...section, line: 0 });
}
