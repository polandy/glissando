import type { Page } from "@playwright/test";

/** A version and, per point, its German title; an empty list is a release without points. */
export type Release = readonly [version: string, titles: readonly string[]];

/** The bundled file, told from the reader's own title constant by the line break after it. */
const RELEASE_TEXT = /(["'`])# What's new(?:\n|\\n)(?:\\.|(?!\1)[^\\])*\1/s;
const BUILT_VERSION = /version:(["'`])\d+\.\d+\.\d+\1,commit:/g;

function releaseText(releases: readonly Release[]): string {
  const sections = releases.flatMap(([version, titles]) => {
    if (titles.length === 0) return [`## ${version}`, "nothing visible: internal"];
    const points = titles.map((title) => `- **${title}.** So geht es. \`Diashow > Stimmung\``);
    return [`## ${version}`, "### de", ...points, "### en", ...points];
  });
  return ["# What's new", "languages: de, en", "since: 0.1.0", ...sections].join("\n");
}

/** Serves the built app as `version` with `releases` as its `whatsnew.md`, from the next load on. */
export async function serveAppAs(
  page: Page,
  version: string,
  releases: readonly Release[],
): Promise<void> {
  await page.unroute("**/assets/index-*.js");
  await page.route("**/assets/index-*.js", async (route) => {
    const response = await route.fetch();
    const script = await response.text();
    if (!RELEASE_TEXT.test(script)) {
      await route.fulfill({ response });
      return;
    }
    const body = script
      .replace(RELEASE_TEXT, () => JSON.stringify(releaseText(releases)))
      .replace(BUILT_VERSION, () => `version:${JSON.stringify(version)},commit:`);
    await route.fulfill({ response, body });
  });
}
