// Free of imports, so the export player's build can check its bundle with it as well.

/** Ends an inline script or hides its end tag; scripts are never rewritten, no escape is safe. */
const UNSAFE_INLINE_SCRIPT = /<\/script|<!--/i;

/** Throws when `script` cannot be inlined unchanged into the page; `source` names it. */
export function assertInlineableScript(script: string, source: string): void {
  const found = UNSAFE_INLINE_SCRIPT.exec(script);
  if (found !== null) {
    throw new Error(
      `${source} holds "${found[0]}" at ${found.index} and cannot be inlined into the page's ` +
        `<script>; write it without that sequence, e.g. "<" + "/script"`,
    );
  }
}
