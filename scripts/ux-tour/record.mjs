import { stripVTControlCharacters } from "node:util";
import { OUT } from "./matrix.mjs";

const failures = [];

function reason(error) {
  const lines = stripVTControlCharacters(String(error.message)).split("\n");
  const clues = ["waiting for", "intercepts pointer events"].map((clue) =>
    lines.find((line) => line.includes(clue))?.trim(),
  );
  return [lines[0], ...clues].filter(Boolean).join(" ");
}

/** The step and screenshot functions of one flow at one width and theme. */
export function createRecorder({ page, flow, size, theme, muted }) {
  const fail = (name, text) => {
    const failure = `${flow} / ${name} (${size.width}, ${theme}): ${text}`;
    failures.push(failure);
    console.log("FAILED", failure);
  };

  async function step(name, fn) {
    try {
      await fn();
    } catch (error) {
      fail(name, reason(error));
    }
  }

  async function settled() {
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await page.waitForFunction(() =>
      [...document.images].every((image) => image.complete || image.loading === "lazy"),
    );
  }

  async function shot(name) {
    if (muted) return;
    await settled();
    if (size.checkScroll) {
      const [scroll, client] = await page.evaluate(() => [
        document.documentElement.scrollWidth,
        document.documentElement.clientWidth,
      ]);
      if (scroll > client) fail(name, `scrolls sideways, ${scroll} px of ${client} px`);
    }
    if (!size.shoot) return;
    const file = `${flow}-${name}-${size.width}-${theme}.png`;
    await page.screenshot({ path: `${OUT}/${file}`, animations: "disabled" });
    console.log("shot", file);
  }

  return { step, shot };
}

export function reportFailures() {
  if (failures.length === 0) {
    console.log("Failures: none");
    return 0;
  }
  console.log(`Failures: ${failures.length}`);
  for (const failure of failures) console.log(`- ${failure}`);
  return 1;
}
