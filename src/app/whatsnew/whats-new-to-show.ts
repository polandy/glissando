import {
  compareVersions,
  POINTS_SECTION,
  isVersion,
  type WhatsNewFile,
  type WhatsNewPoint,
} from "./whatsnew-file";

/** At most this many versions in the notice; the rest are "Earlier versions". */
const NOTICE_VERSIONS = 3;
/** At most this many points of one version in the notice; the full list has them all. */
const NOTICE_POINTS_PER_VERSION = 3;

export interface ShownVersion {
  readonly version: string;
  readonly points: readonly WhatsNewPoint[];
}

export type WhatsNewDecision =
  /** Nothing to show; `storeNow` is the seen version to store at once, null to keep it. */
  | { readonly show: false; readonly storeNow: string | null }
  /** The notice, newest first; `storeOnClose` is stored when the person closes it or opens the full list. */
  | {
      readonly show: true;
      readonly notice: readonly ShownVersion[];
      readonly earlier: readonly ShownVersion[];
      readonly storeOnClose: string;
    };

export interface WhatsNewInput {
  /** null when the file could not be read. */
  readonly file: WhatsNewFile | null;
  readonly running: string;
  /** The seen version stored on this device; null when none is stored. */
  readonly seen: string | null;
  readonly language: string;
}

/** Every version up to the running one that has points, newest first, with all of them. */
export function publishedVersions({
  file,
  running,
  language,
}: Omit<WhatsNewInput, "seen">): readonly ShownVersion[] {
  if (file === null || !isVersion(running)) return [];
  const shownLanguage = file.languages.includes(language)
    ? language
    : (file.languages[0] ?? language);
  const published: ShownVersion[] = [];
  for (const section of file.sections) {
    if (section.kind !== POINTS_SECTION || compareVersions(section.version, running) > 0) continue;
    published.push({ version: section.version, points: section.points[shownLanguage] ?? [] });
  }
  return published.sort((a, b) => compareVersions(b.version, a.version));
}

/** What the app shows after a start, per docs/dev/app/WHATSNEW.md. */
export function whatsNewToShow({ file, running, seen, language }: WhatsNewInput): WhatsNewDecision {
  if (file === null || !isVersion(running)) return { show: false, storeNow: null };
  if (seen === null || !isVersion(seen)) return { show: false, storeNow: running };
  if (compareVersions(seen, running) >= 0) return { show: false, storeNow: null };

  const missed = publishedVersions({ file, running, language }).filter(
    ({ version }) => compareVersions(version, seen) > 0,
  );
  if (missed.length === 0) return { show: false, storeNow: running };
  return {
    show: true,
    notice: missed
      .slice(0, NOTICE_VERSIONS)
      .map((v) => ({ version: v.version, points: v.points.slice(0, NOTICE_POINTS_PER_VERSION) })),
    earlier: missed.slice(NOTICE_VERSIONS),
    storeOnClose: running,
  };
}
