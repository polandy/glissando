import { SEPARATOR } from "../components/separator";
import {
  publishedVersions,
  whatsNewToShow,
  type ShownVersion,
  type WhatsNewInput,
} from "./whats-new-to-show";
import { PLACE_SEPARATOR, type WhatsNewPoint } from "./whatsnew-file";

/** What the notice and its full list say (docs/dev/app/WHATSNEW_SCREEN.md). */
export interface WhatsNewNotice {
  /** The version last seen; null when only the running version is new. */
  readonly since: string | null;
  /** The notice's own versions, with the few points it shows. */
  readonly versions: readonly ShownVersion[];
  /** Every version missed, and all their points together. */
  readonly updateCount: number;
  readonly pointCount: number;
  /** The full list: the notice's versions with all their points, then the older ones. */
  readonly recent: readonly ShownVersion[];
  readonly earlier: readonly ShownVersion[];
}

export function whatsNewNotice(input: WhatsNewInput): WhatsNewNotice | null {
  const decision = whatsNewToShow(input);
  if (!decision.show) return null;
  const { notice: versions, earlier } = decision;
  const recent = publishedVersions(input).slice(0, versions.length);
  const missed = [...recent, ...earlier];
  const onlyRunning = missed.every(({ version }) => version === input.running);
  return {
    since: onlyRunning ? null : input.seen,
    versions,
    updateCount: missed.length,
    pointCount: missed.reduce((count, { points }) => count + points.length, 0),
    recent,
    earlier,
  };
}

/** The bold part as a title, which has no full stop. */
export const pointTitle = ({ what }: WhatsNewPoint): string => what.replace(/\.$/, "");

/** The way there, "Settings · Version". */
export const placeLine = ({ place }: WhatsNewPoint): string =>
  place.split(PLACE_SEPARATOR).join(SEPARATOR);
