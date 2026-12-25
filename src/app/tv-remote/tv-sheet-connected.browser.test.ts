import { flushSync, tick } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { buttonNamed, findButtonNamed } from "../testing/by-role";
import { mountWithTranslator } from "../testing/mount-with-translator";
import { CODE, HIKE, SECRET, harness } from "./tv-session-fixtures";
import TvControl from "./TvControl.svelte";
import "../../styles/tokens.css";
import "../../styles/base.css";

const PHONES = [
  { width: 320, height: 640 },
  { width: 412, height: 915 },
];
const SHOW_HIKE = "„Mountain hike“ auf dem Fernseher zeigen";

const cleanUps: (() => void)[] = [];
afterEach(() => {
  for (const cleanUp of cleanUps.splice(0)) cleanUp();
  document.documentElement.removeAttribute("data-theme");
});

interface Mount {
  /** The slideshow whose screen opened the sheet. */
  slideshow?: { id: string; title: string };
  beforeOpen?(parts: ReturnType<typeof harness>): void;
}

/** The sheet as the TV's code has just connected it. */
async function connected({ slideshow, beforeOpen }: Mount = {}) {
  const parts = harness({ openedFrom: slideshow?.id ?? null });
  beforeOpen?.(parts);
  parts.session.open(CODE);
  const { target, destroy } = mountWithTranslator(TvControl, {
    session: parts.session,
    ...(slideshow === undefined ? {} : { title: slideshow.title }),
  });
  cleanUps.push(destroy);

  async function settle(): Promise<void> {
    await parts.api.settled();
    flushSync();
    await tick();
  }
  await settle();
  const dialog = () => target.querySelector("dialog");
  const button = (text: string) => buttonNamed(target, text);
  const click = async (text: string) => {
    button(text).click();
    await settle();
  };
  return { ...parts, target, dialog, button, click };
}

describe("The connected sheet of a slideshow (tv_remote/IN_THE_APP.md)", () => {
  it("offers the slideshow it was opened from with one button", async () => {
    const { dialog, button, click, api, opened } = await connected({ slideshow: HIKE });

    expect(dialog()?.querySelector('[role="status"]')?.textContent).toContain(
      `Mit Fernseher ${CODE} verbunden`,
    );
    expect(dialog()?.textContent).toContain(
      "Der Fernseher ist bereit. „Mountain hike“ startet, sobald du auf den Knopf tippst.",
    );
    expect(button("Trennen")).toBeTruthy();
    expect(dialog()?.textContent).not.toContain("July 2025");
    await click(SHOW_HIKE);

    expect(api.shown).toEqual([{ remoteSecret: SECRET, slideshowId: "hike" }]);
    expect(opened).toEqual([`/r/${SECRET}`]);
  });

  it("shows its slideshow while the server's list is still loading", async () => {
    const { click, api } = await connected({
      slideshow: HIKE,
      beforeOpen: (parts) => parts.api.hold("list"),
    });

    await click(SHOW_HIKE);

    expect(api.shown).toEqual([{ remoteSecret: SECRET, slideshowId: "hike" }]);
  });

  it("shows the list instead when the server's list lacks the slideshow", async () => {
    const { dialog, target } = await connected({ slideshow: { id: "gone", title: "Gone" } });

    expect(dialog()?.textContent).toContain("Welche Diashow soll der Fernseher zeigen?");
    expect(findButtonNamed(target, "Andere Diashow wählen")).toBeUndefined();
  });

  it("reveals the list behind Andere Diashow wählen", async () => {
    const { dialog, click, api } = await connected({ slideshow: HIKE });

    await click("Andere Diashow wählen");

    expect(dialog()?.textContent).toContain("Welche Diashow soll der Fernseher zeigen?");
    const cards = [...(dialog()?.querySelectorAll<HTMLElement>("button[aria-pressed]") ?? [])];
    expect(cards.map((card) => card.getAttribute("aria-pressed"))).toEqual(["false", "true"]);
    cards[0]?.click();
    await click("Auf dem Fernseher zeigen");
    expect(api.shown).toEqual([{ remoteSecret: SECRET, slideshowId: "july" }]);
  });

  it("shows the list at once when opened without a slideshow", async () => {
    const { dialog, target } = await connected();

    expect(dialog()?.textContent).toContain("Welche Diashow soll der Fernseher zeigen?");
    expect(findButtonNamed(target, "Andere Diashow wählen")).toBeUndefined();
  });

  it("keeps the connection and offers Erneut versuchen when showing fails", async () => {
    const { dialog, click, api, opened } = await connected({ slideshow: HIKE });
    api.down = true;

    await click(SHOW_HIKE);

    expect(dialog()?.querySelector('[role="alert"]')?.textContent).toContain(
      "Die Diashow konnte nicht auf den Fernseher geschickt werden.",
    );
    expect(dialog()?.textContent).toContain(`Mit Fernseher ${CODE} verbunden`);
    expect(api.disconnected).toEqual([]);
    api.down = false;
    await click("Erneut versuchen");
    expect(opened).toEqual([`/r/${SECRET}`]);
  });

  it("reports a list that could not be read only where the list is shown", async () => {
    const { dialog, button, click, api } = await connected({
      slideshow: HIKE,
      beforeOpen: (parts) => (parts.api.listDown = true),
    });

    expect(button(SHOW_HIKE)).toBeTruthy();
    expect(dialog()?.querySelector('[role="alert"]')).toBeNull();
    await click("Andere Diashow wählen");

    expect(dialog()?.querySelector('[role="alert"]')?.textContent).toContain(
      "Deine Diashows konnten nicht gelesen werden.",
    );
    api.listDown = false;
    await click("Erneut versuchen");
    expect(dialog()?.querySelector('[role="alert"]')).toBeNull();
    expect(dialog()?.querySelectorAll("button[aria-pressed]")).toHaveLength(2);
  });

  it("shows the list with Erneut versuchen when its slideshow is gone and the list fails", async () => {
    const { dialog, target, click, api } = await connected({ slideshow: HIKE });
    api.slideshows = api.slideshows.filter(({ id }) => id !== HIKE.id);
    api.listDown = true;

    await click(SHOW_HIKE);

    expect(dialog()?.querySelector('[role="alert"]')?.textContent).toContain(
      "Deine Diashows konnten nicht gelesen werden.",
    );
    expect(findButtonNamed(target, SHOW_HIKE)).toBeUndefined();
    api.listDown = false;
    await click("Erneut versuchen");
    expect(dialog()?.querySelectorAll("button[aria-pressed]")).toHaveLength(1);
  });

  it("moves focus to the list's question after Andere Diashow wählen", async () => {
    const { click } = await connected({ slideshow: HIKE });

    await click("Andere Diashow wählen");

    expect(document.activeElement?.textContent).toBe("Welche Diashow soll der Fernseher zeigen?");
  });

  it.each(["light", "dark"])(
    "wraps a long title without sideways scrolling on a phone, %s",
    async (theme) => {
      document.documentElement.setAttribute("data-theme", theme);
      const title = `Sommerreise ${"Donaudampfschifffahrt".repeat(3)} durch die Berge und ans Meer`;
      const { dialog, button } = await connected({ slideshow: { id: "hike", title } });

      for (const { width, height } of PHONES) {
        await page.viewport(width, height);
        const root = document.documentElement;
        expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
        const show = button(`„${title}“ auf dem Fernseher zeigen`);
        expect(show.getBoundingClientRect().height).toBeGreaterThan(44);
        expect(show.scrollWidth).toBeLessThanOrEqual(show.clientWidth);
        const past = [...(dialog()?.querySelectorAll("*") ?? [])].filter(
          (element) => element.getBoundingClientRect().right > root.clientWidth + 0.5,
        );
        expect(past).toEqual([]);
      }
    },
  );
});
