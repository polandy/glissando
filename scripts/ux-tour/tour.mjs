import { chromium } from "@playwright/test";
import { createKit } from "./kit.mjs";
import { openPage, readArguments } from "./matrix.mjs";
import { createRecorder, reportFailures } from "./record.mjs";
import { tourStart } from "./flow-start.mjs";
import { tourSlideshow } from "./flow-slideshow.mjs";
import { tourEditors } from "./flow-editors.mjs";
import { tourPlayer } from "./flow-player.mjs";

const FLOWS = {
  start: tourStart,
  slideshow: tourSlideshow,
  editors: tourEditors,
  player: tourPlayer,
};
const SET_UP = "start";

async function runFlow(page, flow, size, theme, muted) {
  const recorder = createRecorder({ page, flow, size, theme, muted });
  await recorder.step("flow", () => FLOWS[flow](createKit(page, recorder, size)));
}

const { only, narrowedToOne, widths, themes } = readArguments(
  process.argv.slice(2),
  Object.keys(FLOWS),
);
const browser = await chromium.launch();
for (const size of widths) {
  for (const theme of themes) {
    console.log(`--- ${size.width} ${theme}`);
    const { context, page } = await openPage(browser, size, theme);
    // Every later flow works on the slideshow the start flow creates.
    const selected = narrowedToOne ? [...new Set([SET_UP, only])] : Object.keys(FLOWS);
    for (const flow of selected) {
      await runFlow(page, flow, size, theme, narrowedToOne && flow !== only);
    }
    await context.close();
  }
}
await browser.close();
process.exitCode = reportFailures();
