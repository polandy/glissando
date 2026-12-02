/** Where a long name is cut. */
const ELLIPSIS = "…";

/** Shortens `name` to at most `maxLength` characters by cutting out its middle, so the ending (the extension) stays readable. */
export function middleEllipsis(name: string, maxLength: number): string {
  const characters = [...name];
  if (characters.length <= maxLength) return name;
  const kept = maxLength - ELLIPSIS.length;
  const tail = Math.ceil(kept / 2);
  const head = kept - tail;
  return characters.slice(0, head).join("") + ELLIPSIS + characters.slice(-tail).join("");
}
