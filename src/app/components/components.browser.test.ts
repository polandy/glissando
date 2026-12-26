import { flushSync } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { MAX_SECONDS_PER_PICTURE, MIN_SECONDS_PER_PICTURE } from "../../library/stored-slideshow";
import { mountWithTranslator } from "../testing/mount-with-translator";
import Header from "./Header.svelte";
import Toast from "./Toast.svelte";
import { buttonNamed } from "../testing/by-role";

let destroy = () => {};
afterEach(() => destroy());

describe("Header", () => {
  it("shows the back arrow only with a back handler, and the last crumb as the current place", () => {
    let backs = 0;
    const mounted = mountWithTranslator(Header, {
      crumbs: ["Bibliothek", "Sommer am See"],
      onBack: () => (backs += 1),
    });
    destroy = mounted.destroy;

    buttonNamed(mounted.target, "Zurück").click();

    expect(mounted.target.querySelector('[aria-current="page"]')?.textContent).toBe(
      "Sommer am See",
    );
    expect(backs).toBe(1);
  });

  it("has no back arrow on the start screen", () => {
    const mounted = mountWithTranslator(Header, { crumbs: [] });
    destroy = mounted.destroy;

    expect(mounted.target.querySelector("nav")).not.toBeNull();
    expect(mounted.target.querySelector("button")).toBeNull();
  });
});

describe("Toast", () => {
  it("offers the action and the ✕", () => {
    const calls: string[] = [];
    const mounted = mountWithTranslator(Toast, {
      toast: {
        text: "Musik konnte nicht gelesen werden",
        tone: "error",
        action: { label: "Erneut", run: () => {} },
      },
      onAction: () => calls.push("action"),
      onDismiss: () => calls.push("dismiss"),
    });
    destroy = mounted.destroy;

    mounted.target.querySelector<HTMLButtonElement>(".action")?.click();
    buttonNamed(mounted.target, "Ausblenden").click();
    flushSync();

    expect(mounted.target.querySelector('[role="alert"]')?.textContent).toContain("Erneut");
    expect(calls).toEqual(["action", "dismiss"]);
  });
});
