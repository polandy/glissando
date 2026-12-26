import { parseArgs } from "node:util";

export const BASE_URL = "http://127.0.0.1:4173/";
export const OUT = process.env.UX_TOUR_OUT ?? new URL("./shots/", import.meta.url).pathname;

const STEP_TIMEOUT_MS = 15_000;
const HANDHELD = { hasTouch: true, isMobile: true };

/** `shoot: false` widths are only checked for sideways scrolling. */
const WIDTHS = [
  { width: 320, height: 640, deviceScaleFactor: 2, ...HANDHELD, shoot: true, checkScroll: true },
  { width: 390, height: 844, deviceScaleFactor: 2, ...HANDHELD, shoot: true, checkScroll: false },
  { width: 412, height: 915, deviceScaleFactor: 2, ...HANDHELD, shoot: false, checkScroll: true },
  { width: 820, height: 1180, deviceScaleFactor: 1, ...HANDHELD, shoot: true, checkScroll: false },
  { width: 1280, height: 800, deviceScaleFactor: 1, shoot: true, checkScroll: false },
];
const THEMES = ["light", "dark"];

function narrowed(all, wanted, key, flag) {
  if (wanted === undefined) return all;
  const found = all.filter((entry) => String(key(entry)) === wanted);
  if (found.length === 0)
    throw new Error(`${flag} must be one of ${all.map(key).join(", ")}, not ${wanted}`);
  return found;
}

export function readArguments(argv, flowNames) {
  const { values } = parseArgs({
    args: argv,
    options: { only: { type: "string" }, width: { type: "string" }, theme: { type: "string" } },
  });
  return {
    only: narrowed(flowNames, values.only, (name) => name, "--only")[0],
    narrowedToOne: values.only !== undefined,
    widths: narrowed(WIDTHS, values.width, (entry) => entry.width, "--width"),
    themes: narrowed(THEMES, values.theme, (theme) => theme, "--theme"),
  };
}

export async function openPage(browser, size, theme) {
  const context = await browser.newContext({
    viewport: { width: size.width, height: size.height },
    deviceScaleFactor: size.deviceScaleFactor,
    hasTouch: size.hasTouch ?? false,
    isMobile: size.isMobile ?? false,
    colorScheme: theme,
    reducedMotion: "reduce",
    locale: "en-US",
    serviceWorkers: "block",
    acceptDownloads: true,
  });
  context.setDefaultTimeout(STEP_TIMEOUT_MS);
  const page = await context.newPage();
  await page.addInitScript(() => {
    StorageManager.prototype.persisted = () => Promise.resolve(true);
    // The native save dialog cannot be answered in a headless run.
    Reflect.deleteProperty(globalThis.Window.prototype, "showSaveFilePicker");
    Reflect.deleteProperty(globalThis, "showSaveFilePicker");
    globalThis.Element.prototype.requestFullscreen = () => Promise.reject(new TypeError("no fs"));
  });
  page.on("pageerror", (error) => console.log("PAGEERROR", error.message));
  return { context, page };
}
