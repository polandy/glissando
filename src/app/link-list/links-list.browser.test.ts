import { flushSync } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { COPIED_FEEDBACK_MS } from "../share-link/share-link-session";
import { SKELETON_AFTER_MS } from "./link-list-session";
import { AUTUMN, GARDEN, LAKE, listedLink } from "./testing/fake-link-list-api";
import { mountLinks, unmountLinks } from "./testing/links-step-harness";

afterEach(() => {
  unmountLinks();
  document.documentElement.removeAttribute("data-theme");
});

const LEAD = "Links zu Diashows, die auf einem Gerät liegen.";
const COPY_LAKE = "Link zu „Sommer am See“ kopieren";
const OFF_LAKE = "Link zu „Sommer am See“ ausschalten";
const MANY = [
  ...Array.from({ length: 11 }, (_, index) => listedLink(`n${String(index)}`)),
  listedLink("long", { title: "Ein sehr langer Titel, der in keine Zeile eines Handys passt" }),
];

describe("the list of links (share_link/LINK_LIST.md)", () => {
  it("shows the links that are on first, then the expired ones, with three lines each", async () => {
    const { open, titles, texts } = mountLinks([GARDEN, LAKE, AUTUMN], { mine: ["lake"] });

    await open();

    expect(texts("h2")).toEqual(["Links"]);
    expect(texts(".summary")).toEqual(["3 Links · 352 MB auf deinem Glissando-Server"]);
    expect(titles()).toEqual(["Sommer am See", "Wanderung im Herbst", "Geburtstag im Garten"]);
    expect(texts("ul + .eyebrow")).toEqual(["Abgelaufen"]);
    expect(texts(".badge")).toEqual(["An", "An", "Abgelaufen"]);
    expect(texts(".sub")).toEqual([
      "48 Bilder · 86 MB",
      "112 Bilder · 214 MB",
      "31 Bilder · 52 MB",
    ]);
    expect(texts(".facts p")).toEqual([
      ...["Erstellt am 03.12.2026 · von diesem Gerät", "Zuletzt geöffnet am 20.12.2026"],
      "Gilt, bis du ihn ausschaltest.",
      ...["Erstellt am 03.12.2026", "Noch nie geöffnet", "Gilt bis 24.01.2027."],
      ...["Erstellt am 03.12.2026", "Noch nie geöffnet"],
      "Am 02.12.2026 abgelaufen. Wird am 01.01.2027 gelöscht.",
    ]);
  });

  it("says since when a link from before the noting was not opened", async () => {
    const share = { ...LAKE.share, createdAt: "2026-09-01T09:30:00.000Z" };
    const { open, texts } = mountLinks([{ ...LAKE, share, lastOpenedAt: null }]);

    await open();

    expect(texts(".facts p")[1]).toBe("Seit 01.10.2026 nicht geöffnet");
  });

  it("offers no copying of an expired link, only turning it off", async () => {
    const { open, hasButton } = mountLinks([LAKE, GARDEN]);

    await open();

    expect(hasButton(COPY_LAKE)).toBe(true);
    expect(hasButton("Link zu „Geburtstag im Garten“ ausschalten")).toBe(true);
    expect(hasButton("Link zu „Geburtstag im Garten“ kopieren")).toBe(false);
  });

  it("offers no copying where the browser has no clipboard", async () => {
    const { open, hasButton } = mountLinks([LAKE], { withClipboard: false });

    await open();

    expect(hasButton(OFF_LAKE)).toBe(true);
    expect(hasButton(COPY_LAKE)).toBe(false);
  });

  it("shows two skeleton rows of a row's size only after 300 ms", async () => {
    const { api, scheduler, openStep, sheet, settle } = mountLinks([LAKE, AUTUMN]);
    const height = (selector: string) =>
      sheet().querySelector(selector)?.getBoundingClientRect().height;
    const release = api.hold();
    openStep();

    scheduler.advance(SKELETON_AFTER_MS - 1);
    flushSync();
    expect(sheet().textContent).toContain(LEAD);
    expect(sheet().querySelector("[aria-busy]")).toBeNull();
    scheduler.advance(1);
    flushSync();

    expect(sheet().querySelectorAll('[aria-busy="true"] li')).toHaveLength(2);
    const [row, summary] = [height("li"), height(".summary")];
    release();
    await settle();
    expect(sheet().querySelector("[aria-busy]")).toBeNull();
    expect(height("li")).toBeCloseTo(row ?? 0, 0);
    expect(height(".summary")).toBeCloseTo(summary ?? 0, 0);
  });

  it("explains an empty list without a button", async () => {
    const { open, sheet, texts } = mountLinks([]);

    await open();

    expect(texts(".empty h3")).toEqual(["Hier stehen deine Links"]);
    expect(sheet().querySelectorAll("button")).toHaveLength(2);
  });

  it("says that the list could not be read and reads it again on Erneut versuchen", async () => {
    const { api, open, press, sheet, titles } = mountLinks([LAKE]);
    api.down = true;
    await open();
    expect(sheet().querySelector('[role="alert"]')?.textContent).toContain(
      "Die Links konnten nicht gelesen werden.",
    );

    api.down = false;
    await press("Erneut versuchen");

    expect(titles()).toEqual(["Sommer am See"]);
    expect(sheet().querySelector('[role="alert"]')).toBeNull();
    expect(document.activeElement?.textContent).toBe("Links");
  });

  it("without the server keeps the list and copying, but not turning off", async () => {
    const { reachability, api, open, button, copied, confirm, press, sheet, settle, leftTitles } =
      mountLinks([LAKE, AUTUMN]);
    await open();

    reachability.set(false);
    flushSync();
    expect(sheet().querySelector(".notice.warn")?.textContent).toContain(
      "Du siehst den Stand von vorhin",
    );
    expect(button(OFF_LAKE).getAttribute("aria-disabled")).toBe("true");
    await press(OFF_LAKE);
    expect(confirm()).toBeNull();
    await press(COPY_LAKE);
    expect(copied).toEqual(["https://photos.example.org/s/token-of-lake"]);

    api.links = [LAKE];
    reachability.set(true);
    await settle();
    expect(await leftTitles()).toEqual(["Sommer am See"]);
    expect(sheet().querySelector(".notice")).toBeNull();
    expect(button(OFF_LAKE).getAttribute("aria-disabled")).toBe("false");
  });

  it.each(["de", "en"] as const)(
    "says Copied for two seconds without the button changing its size (%s)",
    async (language) => {
      const { open, scheduler, sheet, settle } = mountLinks([LAKE], { language });
      await open();
      const button = sheet().querySelector<HTMLButtonElement>(".copy");
      const status = () => sheet().querySelector('.sr-only[role="status"]')?.textContent;
      const box = () => JSON.stringify(button?.getBoundingClientRect());
      const before = box();

      button?.click();
      await settle();
      expect(button?.classList.contains("copied")).toBe(true);
      expect(button?.innerText.trim()).toBe(language === "de" ? "Kopiert" : "Copied");
      expect(status()).toBe(language === "de" ? "Kopiert" : "Copied");
      expect(box()).toBe(before);
      scheduler.advance(COPIED_FEEDBACK_MS);
      flushSync();

      expect(button?.innerText.trim()).toBe(language === "de" ? "Link kopieren" : "Copy link");
      expect(status()).toBe("");
      expect(box()).toBe(before);
    },
  );

  it("keeps its head in view while many links scroll", async () => {
    await page.viewport(390, 844);
    const { open, sheet } = mountLinks(MANY);
    await open();
    const top = () => sheet().querySelector("header")?.getBoundingClientRect().top;
    const before = top();

    sheet().scrollTo(0, 600);

    expect(sheet().scrollTop).toBe(600);
    expect(top()).toBe(before);
  });

  it.each([
    ["light", 320],
    ["light", 390],
    ["light", 744],
    ["dark", 320],
    ["dark", 390],
    ["dark", 744],
  ] as const)("scrolls nothing sideways, %s at %i px", async (theme, width) => {
    document.documentElement.setAttribute("data-theme", theme);
    await page.viewport(width, 844);
    const { open, sheet, titles } = mountLinks([...MANY, AUTUMN, GARDEN], { mine: ["n0"] });
    await open();
    expect(titles()).toHaveLength(14);

    expect(sheet().scrollWidth).toBeLessThanOrEqual(sheet().clientWidth);
    const right = sheet().getBoundingClientRect().right;
    const past = [...sheet().querySelectorAll("*")].filter(
      (element) => element.getBoundingClientRect().right > right + 0.5,
    );
    expect(past).toEqual([]);
  });
});
