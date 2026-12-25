import { flushSync, tick } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { mountWithTranslator } from "../testing/mount-with-translator";
import { CODE, SECRET, harness } from "./tv-session-fixtures";
import TvControl from "./TvControl.svelte";
import { buttonNamed } from "../testing/by-role";

let destroy: (() => void) | null = null;
afterEach(() => {
  destroy?.();
  destroy = null;
  document.documentElement.removeAttribute("data-theme");
});

const PHONES = [
  { width: 320, height: 640 },
  { width: 412, height: 915 },
];

let opener: HTMLButtonElement | null = null;
afterEach(() => {
  opener?.remove();
  opener = null;
});

async function mountControl({ prefilled = null as string | null } = {}) {
  const parts = harness({ openedFrom: "hike" });
  if (prefilled !== null) parts.session.open(prefilled);
  const openedBy = document.body.appendChild(document.createElement("button"));
  opener = openedBy;
  const mounted = mountWithTranslator(TvControl, {
    session: parts.session,
    onClosed: () => openedBy.focus(),
  });
  destroy = mounted.destroy;
  const { target } = mounted;

  async function settle(): Promise<void> {
    await parts.api.settled();
    flushSync();
    await tick();
  }
  await settle();
  const dialog = () => target.querySelector("dialog");
  const boxes = () => [...target.querySelectorAll<HTMLInputElement>(".code input")];
  const button = (text: string) => buttonNamed(target, text);
  const click = async (text: string) => {
    button(text).click();
    await settle();
  };
  const openSheet = async () => {
    parts.session.open();
    await settle();
  };
  /** Puts `text` into a box as typing or pasting does. */
  const enter = async (index: number, text: string) => {
    const box = boxes()[index];
    if (box === undefined) throw new Error(`no box ${String(index)}`);
    box.value = text;
    box.dispatchEvent(new InputEvent("input", { bubbles: true }));
    await settle();
  };
  return { ...parts, target, dialog, boxes, button, click, openedBy, openSheet, enter };
}

describe("The Show on TV sheet (tv_remote/IN_THE_APP.md)", () => {
  it("opens on the code step with the TV's address", async () => {
    const { openSheet, dialog, boxes } = await mountControl();

    await openSheet();

    expect(dialog()?.textContent).toContain("Öffne photos.example.org/tv im Browser");
    expect(boxes()).toHaveLength(4);
    expect(document.activeElement).toBe(boxes()[0]);
  });

  it("fills the boxes letter by letter, upper-cased, and waits for four", async () => {
    const { openSheet, enter, boxes, dialog, api } = await mountControl();
    await openSheet();

    await enter(0, "k");
    await enter(1, "1");
    expect(boxes().map((box) => box.value)).toEqual(["K", "", "", ""]);
    await enter(1, "x");
    await enter(2, "q");

    expect(boxes().map((box) => box.value)).toEqual(["K", "X", "Q", ""]);
    expect(document.activeElement).toBe(boxes()[3]);
    expect(dialog()?.textContent).toContain(
      "Nach dem vierten Buchstaben verbindet es sich von selbst.",
    );
    expect(api.codes.has(CODE)).toBe(true);
  });

  it("connects after the fourth letter without a button", async () => {
    const { openSheet, enter, boxes, dialog, api } = await mountControl();
    await openSheet();
    await enter(0, "KXQ");
    const answer = api.hold("claim");

    await enter(3, "m");

    expect(dialog()?.querySelector('[role="status"]')?.textContent).toBe("Verbinde …");
    expect(boxes().map((box) => box.readOnly)).toEqual([true, true, true, true]);
    expect([...(dialog()?.querySelectorAll("button") ?? [])]).toHaveLength(1);
    answer();
    await expect.element(page.getByRole("button", { name: "Trennen" })).toBeVisible();
  });

  it("fills all four boxes from a pasted code", async () => {
    const { openSheet, enter, boxes, api } = await mountControl();
    await openSheet();
    api.hold("claim");

    await enter(0, "kx-qm");

    expect(boxes().map((box) => box.value)).toEqual(["K", "X", "Q", "M"]);
  });

  it("shows the wrong-code notice under emptied boxes with focus on the first", async () => {
    const { openSheet, enter, dialog, boxes } = await mountControl();
    await openSheet();

    await enter(0, "ABCD");

    const notice = dialog()?.querySelector('[role="alert"]');
    expect(notice?.textContent?.replace(/\s+/g, " ").trim()).toBe(
      "Der Code passt zu keinem Fernseher. Prüfe die Buchstaben am Fernseher und gib sie noch einmal ein.",
    );
    expect(boxes().map((box) => box.value)).toEqual(["", "", "", ""]);
    expect(document.activeElement).toBe(boxes()[0]);
    const lastBox = boxes()[3]?.getBoundingClientRect();
    expect(notice?.getBoundingClientRect().top).toBeGreaterThan(lastBox?.bottom ?? Infinity);
    await enter(0, "k");
    expect(dialog()?.querySelector('[role="alert"]')).toBeNull();
  });

  it("disables the boxes after too many wrong codes", async () => {
    const { openSheet, enter, dialog, boxes, api } = await mountControl();
    api.lockedOut = true;
    await openSheet();

    await enter(0, CODE);

    expect(dialog()?.querySelector('[role="alert"]')?.textContent).toContain(
      "Zu viele falsche Codes. Warte ein paar Minuten und versuche es dann noch einmal.",
    );
    expect(boxes().map((box) => box.disabled)).toEqual([true, true, true, true]);
    expect(boxes().map((box) => getComputedStyle(box).opacity)).toEqual(Array(4).fill("0.45"));
    expect(dialog()?.textContent).not.toContain("von selbst");
    expect(dialog()?.querySelector('button[aria-label="Schließen"]')).not.toBeNull();
  });

  it.each(["light", "dark"])(
    "never scrolls sideways on a phone, whatever the code step says, %s",
    async (theme) => {
      document.documentElement.setAttribute("data-theme", theme);
      const { openSheet, enter, dialog, api } = await mountControl();
      await openSheet();
      const fits = async () => {
        for (const { width, height } of PHONES) {
          await page.viewport(width, height);
          const root = document.documentElement;
          expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
          const past = [...(dialog()?.querySelectorAll("*") ?? [])].filter(
            (element) => element.getBoundingClientRect().right > root.clientWidth + 0.5,
          );
          expect(past).toEqual([]);
        }
      };

      await fits();
      await enter(0, "ABCD");
      await fits();
      api.down = true;
      await enter(0, CODE);
      await fits();
      api.down = false;
      api.lockedOut = true;
      await enter(3, CODE.slice(3));
      expect(dialog()?.textContent).toContain("Zu viele falsche Codes");
      await fits();
    },
  );

  it("offers the slideshows after connecting, then shows the chosen one on the TV", async () => {
    const { openSheet, enter, click, dialog, opened, api } = await mountControl();
    await openSheet();
    await enter(0, CODE);

    expect(dialog()?.querySelector(".pill")?.textContent).toBe(`Mit Fernseher ${CODE} verbunden`);
    const pressed = dialog()?.querySelector('.card[aria-pressed="true"]');
    expect(pressed?.textContent).toContain("Mountain hike");
    expect(pressed?.textContent).toContain("96 Bilder · 6:40");
    [...(dialog()?.querySelectorAll<HTMLElement>(".card") ?? [])][0]?.click();
    await click("Auf dem Fernseher zeigen");

    expect(api.shown).toEqual([{ remoteSecret: SECRET, slideshowId: "july" }]);
    expect(opened).toEqual([`/r/${SECRET}`]);
  });

  it("opens connected at once from the TV's QR code", async () => {
    const { dialog, button } = await mountControl({ prefilled: CODE });

    expect(button("Trennen")).toBeTruthy();
    expect(dialog()?.textContent).toContain("Welche Diashow soll der Fernseher zeigen?");
  });

  it("shows the server's error with Erneut versuchen, which connects", async () => {
    const { openSheet, enter, click, dialog, api } = await mountControl();
    await openSheet();
    api.down = true;
    await enter(0, CODE);

    expect(dialog()?.querySelector('[role="alert"]')?.textContent).toContain(
      "Dein Glissando-Server antwortet nicht.",
    );
    api.down = false;
    await click("Erneut versuchen");

    expect(dialog()?.querySelector('[role="alert"]')).toBeNull();
    expect(dialog()?.textContent).toContain("Welche Diashow soll der Fernseher zeigen?");
  });

  it("disconnects on Trennen and gives focus back to what opened it", async () => {
    const { openSheet, enter, click, dialog, openedBy, api } = await mountControl();
    await openSheet();
    await enter(0, CODE);

    await click("Trennen");

    expect(api.disconnected).toEqual([SECRET]);
    expect(dialog()).toBeNull();
    await tick();
    expect(document.activeElement).toBe(openedBy);
  });
});
