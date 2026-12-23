import "../../styles/tokens.css";
import "../../styles/base.css";
import { flushSync } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { button, element, mountEditor, unmountEditor, view } from "./picture-editor-harness";

const PHONE_WIDTHS = [412, 320];
const DESKTOP = { width: 1280, height: 900 };

afterEach(async () => {
  unmountEditor();
  await page.viewport(DESKTOP.width, DESKTOP.height);
});

const top = (selector: string) => element(selector).getBoundingClientRect().top;
const bottom = (selector: string) => element(selector).getBoundingClientRect().bottom;
const hairline = (selector: string) => getComputedStyle(element(selector)).borderTopWidth;

/** One grapheme of five code points (eight UTF-16 units). */
const FAMILY = "👨‍👩‍👧";

const field = () => element<HTMLInputElement>('input[type="text"]');
const counter = () => element(".caption .count").textContent;
const previewCaption = () => document.querySelector(".preview [data-caption]");

function type(text: string): void {
  field().value = text;
  field().dispatchEvent(new Event("input", { bubbles: true }));
  flushSync();
}

describe("PictureEditorScreen, the caption", () => {
  it("offers a one-line caption field first in the panel, with its counter and hint", () => {
    mountEditor(view({ caption: "Am Steg" }));

    const section = element(".caption");
    expect(element(".who").nextElementSibling).toBe(section);
    expect(element(".caption label").textContent).toBe("Bildtitel");
    expect(field().value).toBe("Am Steg");
    expect(field().placeholder).toBe("z. B. Abends am Steg");
    expect(field().getAttribute("enterkeyhint")).toBe("done");
    expect(counter()).toBe("7 / 80");
    expect(section.textContent).toContain("Steht im Player unten links");
  });

  it.each(PHONE_WIDTHS)(
    "puts the caption above picture length, transition and motion at %i px",
    async (width) => {
      await page.viewport(width, 915);
      mountEditor();

      const timing = '[aria-labelledby="timing-label"]';
      expect(bottom(".who")).toBeLessThanOrEqual(top(".caption"));
      expect(bottom(".caption")).toBeLessThanOrEqual(top(timing));
      expect(bottom(timing)).toBeLessThanOrEqual(top(".motion"));
    },
  );

  it("reaches the picture length before any motion control when tabbing on from the caption", async () => {
    mountEditor();
    field().focus();

    await userEvent.tab();

    expect(document.activeElement?.getAttribute("aria-label")).toBe("Bilddauer");
  });

  it("draws no hairline above the caption and one above timing and motion", () => {
    mountEditor();

    expect(hairline(".caption")).toBe("0px");
    expect(hairline(".timing-slot")).toBe("1px");
    expect(hairline(".motion")).toBe("1px");
  });

  it("hands every keystroke on as typed and counts its characters", () => {
    const { calls } = mountEditor();

    type("Abends ");

    expect(calls.captions).toEqual(["Abends "]);
    expect(counter()).toBe("7 / 80");
  });

  it("caps the text at 80 characters as the counter counts them, a ZWJ emoji as one", () => {
    const { calls } = mountEditor();

    type(FAMILY.repeat(81));

    expect(field().value).toBe(FAMILY.repeat(80));
    expect(counter()).toBe("80 / 80");
    expect(calls.captions.at(-1)).toBe(FAMILY.repeat(80));
  });

  it("lets 80 emoji in, more than 80 UTF-16 units", () => {
    mountEditor();

    type("🌅".repeat(80));

    expect(field().hasAttribute("maxlength")).toBe(false);
    expect(field().value).toBe("🌅".repeat(80));
    expect(counter()).toBe("80 / 80");
  });

  it("keeps the caret where it was when a paste in the middle is cut", () => {
    mountEditor();
    field().focus();
    field().value = "a".repeat(85);
    field().setSelectionRange(41, 41);

    field().dispatchEvent(new Event("input", { bubbles: true }));
    flushSync();

    expect(field().value).toBe("a".repeat(80));
    expect(field().selectionStart).toBe(41);
  });

  it("describes the field by its hint and its counter, under the visible label only", () => {
    mountEditor(view({ caption: "Am Steg" }));

    const described = (field().getAttribute("aria-describedby") ?? "").split(" ");
    const descriptions = described.map((id) => document.getElementById(id)?.textContent?.trim());
    expect(descriptions).toContain("7 / 80");
    expect(descriptions.some((text) => text?.startsWith("Steht im Player unten links"))).toBe(true);
    expect(element(".caption").hasAttribute("aria-label")).toBe(false);
  });

  it("shows the clear button only while there is text; it empties the field and keeps focus", () => {
    const { calls } = mountEditor();
    expect(document.querySelector('[aria-label="Bildtitel entfernen"]')).toBeNull();
    type("Steg");

    button("Bildtitel entfernen").click();
    flushSync();

    expect(field().value).toBe("");
    expect(calls.clearedCaptions).toBe(1);
    expect(document.activeElement).toBe(field());
    expect(document.querySelector('[aria-label="Bildtitel entfernen"]')).toBeNull();
  });

  it("leaves the field on Enter", () => {
    mountEditor();
    field().focus();

    field().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));

    expect(document.activeElement).not.toBe(field());
  });

  it("tidies the text on leaving the field, as it is stored", () => {
    mountEditor();
    field().focus();
    type("  Abends\tam   Steg ");

    field().blur();
    flushSync();

    expect(field().value).toBe("Abends am Steg");
    expect(counter()).toBe("14 / 80");
  });

  it("shows the caption in the preview as the player will, and none while empty", () => {
    mountEditor();
    expect(element(".preview")).toBeDefined();
    expect(previewCaption()).toBeNull();

    type("  Abends am Steg");

    expect(previewCaption()?.textContent).toBe("Abends am Steg");
  });
});
