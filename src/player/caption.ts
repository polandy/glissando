/** Counted in graphemes, as the user sees characters. */
export const MAX_CAPTION_LENGTH = 80;

/** What a stored or parsed caption must be; error messages name it as the fix. */
export const CAPTION_RULE = `a single-line string of 1 to ${MAX_CAPTION_LENGTH} characters without leading, trailing or repeated whitespace`;

const WHITESPACE_RUN = /\s+/g;

const graphemeSegmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** `text` split into graphemes, the units the caption limit counts and a line may break between. */
export function graphemes(text: string): string[] {
  return Array.from(graphemeSegmenter.segment(text), ({ segment }) => segment);
}

/** The length the caption limit counts: graphemes. */
export function captionLength(text: string): number {
  return graphemes(text).length;
}

/** `text` cut to at most `MAX_CAPTION_LENGTH` graphemes, never inside one; otherwise as is. */
export function withinCaptionLimit(text: string): string {
  const all = graphemes(text);
  return all.length <= MAX_CAPTION_LENGTH ? text : all.slice(0, MAX_CAPTION_LENGTH).join("");
}

/** Collapses whitespace, trims and truncates; empty means no caption. */
export function normalizeCaption(typed: string): string | undefined {
  const collapsed = typed.replace(WHITESPACE_RUN, " ").trim();
  const normal = withinCaptionLimit(collapsed).trimEnd();
  return normal === "" ? undefined : normal;
}

/** True for a caption exactly as `normalizeCaption` leaves it. */
export function isCaption(value: unknown): value is string {
  return typeof value === "string" && value !== "" && normalizeCaption(value) === value;
}
