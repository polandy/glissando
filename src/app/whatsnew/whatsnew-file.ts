// The reader of whatsnew.md (docs/dev/app/WHATSNEW.md), shared by the app and the check.

/** A section's kind: its points, or the line marking a release without visible news. */
export const POINTS_SECTION = "points";
const NOTHING_VISIBLE_SECTION = "nothing-visible";

/** One thing a person can do now: the bold part, one sentence, and where in the app. */
export interface WhatsNewPoint {
  readonly what: string;
  readonly sentence: string;
  readonly place: string;
}

export type WhatsNewSection =
  | {
      readonly version: string;
      readonly line: number;
      readonly kind: typeof POINTS_SECTION;
      /** The same number of points under every language of the header. */
      readonly points: Readonly<Record<string, readonly WhatsNewPoint[]>>;
    }
  | {
      readonly version: string;
      readonly line: number;
      readonly kind: typeof NOTHING_VISIBLE_SECTION;
      readonly reason: string;
    };

export interface WhatsNewFile {
  /** The app's languages, its default first. */
  readonly languages: readonly string[];
  /** The first version the rules apply to. */
  readonly since: string;
  /** Newest first, as written. */
  readonly sections: readonly WhatsNewSection[];
}

export interface WhatsNewProblem {
  readonly line: number;
  /** The section the problem is in; null in the header. */
  readonly version: string | null;
  readonly message: string;
}

export type WhatsNewParse =
  | { readonly ok: true; readonly file: WhatsNewFile }
  | { readonly ok: false; readonly problems: readonly WhatsNewProblem[] };

const MAX_POINTS_PER_LANGUAGE = 5;
const MAX_CHARACTERS_BEFORE_PLACE = 160;

const TITLE = "# What's new";
const LANGUAGES_PREFIX = "languages:";
const SINCE_PREFIX = "since:";
const NOTHING_VISIBLE_PREFIX = "nothing visible:";
const SECTION = /^## (.*)$/;
const LANGUAGE_BLOCK = /^### (.*)$/;
const VERSION = /^(\d+)\.(\d+)\.(\d+)$/;
const LANGUAGE_CODE = /^[a-z]{2}$/;
const POINT = /^- \*\*([^*]+)\*\* ([^`]+) `([^`]+)`$/;
export const PLACE_SEPARATOR = " > ";
const LINK = /\]\(|\[[^\]]*\]/;
const URL = /[a-z]+:\/\//i;
const ISSUE_NUMBER = /#\d/;
const OTHER_MARKDOWN = /[*_`<>]/;

export function isVersion(text: string): boolean {
  return VERSION.test(text);
}

/** Orders release versions by number (0.1.9 before 0.1.10); both must be versions. */
export function compareVersions(a: string, b: string): number {
  const [pa, pb] = [a, b].map((v) => v.split(".").map(Number));
  for (let i = 0; i < 3; i++) {
    const difference = (pa?.[i] ?? 0) - (pb?.[i] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

interface SectionDraft {
  version: string;
  line: number;
  nothingVisible: { reason: string; line: number } | null;
  blocks: { language: string; line: number; points: WhatsNewPoint[]; pointLines: number }[];
}

export function parseWhatsNew(text: string): WhatsNewParse {
  const problems: WhatsNewProblem[] = [];
  const lines = text.split(/\r?\n/);
  let title = false;
  let languages: string[] | null = null;
  let since: string | null = null;
  const drafts: SectionDraft[] = [];
  const problem = (line: number, version: string | null, message: string) =>
    problems.push({ line, version, message });

  lines.forEach((raw, index) => {
    const line = index + 1;
    const content = raw.trimEnd();
    if (content === "") return;
    const section = drafts.at(-1);
    const heading = SECTION.exec(content);
    if (heading) {
      const version = heading[1] ?? "";
      if (!isVersion(version))
        problem(line, null, `"${content}" is no section heading: write ## <x.y.z>`);
      else if (drafts.some((d) => d.version === version))
        problem(line, version, `${version} has a section twice`);
      drafts.push({ version, line, nothingVisible: null, blocks: [] });
      return;
    }
    if (!section) {
      if (!title && content === TITLE) title = true;
      else if (content.startsWith(LANGUAGES_PREFIX) && languages === null) {
        languages = readLanguages(content.slice(LANGUAGES_PREFIX.length), (m) =>
          problem(line, null, m),
        );
      } else if (content.startsWith(SINCE_PREFIX) && since === null) {
        since = content.slice(SINCE_PREFIX.length).trim();
        if (!isVersion(since)) problem(line, null, `since: "${since}" is no version x.y.z`);
      } else problem(line, null, `"${content}" does not belong in the header`);
      return;
    }
    readSectionLine(section, content, line, (m) => problem(line, section.version, m));
  });

  if (!title) problem(1, null, `the file starts with the title "${TITLE}"`);
  if (languages === null) problem(1, null, `the header lacks "${LANGUAGES_PREFIX} <codes>"`);
  if (since === null) problem(1, null, `the header lacks "${SINCE_PREFIX} <version>"`);
  const sections = drafts.map((d) => finishSection(d, languages ?? [], problem));
  if (problems.length > 0 || languages === null || since === null) {
    return { ok: false, problems: [...problems].sort((a, b) => a.line - b.line) };
  }
  return { ok: true, file: { languages, since, sections: sections.filter((s) => s !== null) } };
}

function readLanguages(list: string, problem: (message: string) => void): string[] {
  const codes = list.split(",").map((c) => c.trim());
  for (const code of codes) {
    if (!LANGUAGE_CODE.test(code)) problem(`languages: "${code}" is no two-letter language code`);
  }
  const twice = codes.filter((c, i) => codes.indexOf(c) !== i);
  if (twice.length > 0) problem(`languages: ${twice.join(", ")} is named twice`);
  return codes;
}

function readSectionLine(
  section: SectionDraft,
  content: string,
  line: number,
  problem: (message: string) => void,
): void {
  const block = LANGUAGE_BLOCK.exec(content);
  if (block) {
    section.blocks.push({ language: block[1] ?? "", line, points: [], pointLines: 0 });
    return;
  }
  if (content.startsWith(NOTHING_VISIBLE_PREFIX)) {
    const reason = content.slice(NOTHING_VISIBLE_PREFIX.length).trim();
    if (reason === "") problem(`"${NOTHING_VISIBLE_PREFIX}" needs a reason after it`);
    if (section.nothingVisible) problem(`"${NOTHING_VISIBLE_PREFIX}" stands once in a section`);
    section.nothingVisible = { reason, line };
    return;
  }
  const current = section.blocks.at(-1);
  if (content.startsWith("- ") && current) {
    current.pointLines++;
    const point = readPoint(content, problem);
    if (point) current.points.push(point);
    return;
  }
  problem(
    `"${content}" does not belong here: a section holds ### <language> blocks of points or one "${NOTHING_VISIBLE_PREFIX} <reason>" line`,
  );
}

function readPoint(content: string, problem: (message: string) => void): WhatsNewPoint | null {
  const match = POINT.exec(content);
  const [what, sentence, place] = [match?.[1]?.trim(), match?.[2]?.trim(), match?.[3]];
  if (!what || !sentence || place === undefined) {
    problem(
      `"${content}" is no point: write - **<what you can do now>.** <one sentence>. \`<where>\``,
    );
    return null;
  }
  const prose = `${what} ${sentence}`;
  const labels = place.split(PLACE_SEPARATOR);
  for (const text of [prose, ...labels]) {
    if (URL.test(text)) problem(`a point holds no URL: "${content}"`);
    else if (LINK.test(text) || OTHER_MARKDOWN.test(text))
      problem(`a point holds no other Markdown: "${content}"`);
    if (ISSUE_NUMBER.test(text)) problem(`a point holds no issue number: "${content}"`);
  }
  const length = [...prose].length;
  if (length > MAX_CHARACTERS_BEFORE_PLACE) {
    problem(
      `a point has ${length} characters before the place, at most ${MAX_CHARACTERS_BEFORE_PLACE}: "${content}"`,
    );
  }
  if (labels.some((label) => label.trim() === "" || label !== label.trim())) {
    problem(`the place "${place}" is the app's labels joined by "${PLACE_SEPARATOR}", none empty`);
  }
  return { what, sentence, place };
}

function finishSection(
  draft: SectionDraft,
  languages: readonly string[],
  problem: (line: number, version: string | null, message: string) => void,
): WhatsNewSection | null {
  const { version, line } = draft;
  const say = (at: number, message: string) => problem(at, version, message);
  if (draft.nothingVisible) {
    if (draft.blocks.length > 0)
      say(
        draft.nothingVisible.line,
        `"${NOTHING_VISIBLE_PREFIX}" stands alone: no points beside it`,
      );
    return { version, line, kind: NOTHING_VISIBLE_SECTION, reason: draft.nothingVisible.reason };
  }
  if (draft.blocks.length === 0) {
    say(line, `${version} is empty: write points or "${NOTHING_VISIBLE_PREFIX} <reason>"`);
    return null;
  }
  const written = draft.blocks.map((b) => b.language);
  for (const block of draft.blocks) {
    if (!languages.includes(block.language))
      say(block.line, `${version}: the header names no language "${block.language}"`);
    else if (written.indexOf(block.language) !== written.lastIndexOf(block.language))
      say(block.line, `${version}: ### ${block.language} twice`);
    if (block.pointLines === 0) say(block.line, `${version}: ### ${block.language} has no point`);
    if (block.pointLines > MAX_POINTS_PER_LANGUAGE) {
      say(
        block.line,
        `${version}: ### ${block.language} has ${block.pointLines} points, at most ${MAX_POINTS_PER_LANGUAGE}: fold the closest together`,
      );
    }
  }
  const missing = languages.filter((l) => !written.includes(l));
  if (missing.length > 0) say(line, `${version} lacks ### ${missing.join(", ### ")}`);
  const known = written.filter((l) => languages.includes(l));
  if (missing.length === 0 && known.join() !== languages.filter((l) => known.includes(l)).join()) {
    say(line, `${version}: the languages follow the header's order ${languages.join(", ")}`);
  }
  const counts = new Set(draft.blocks.map((b) => b.pointLines));
  if (counts.size > 1 && !counts.has(0))
    say(line, `${version}: every language has the same number of points`);
  const points = Object.fromEntries(draft.blocks.map((b) => [b.language, b.points]));
  return { version, line, kind: POINTS_SECTION, points };
}
