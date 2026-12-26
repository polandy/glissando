import { afterEach, describe, expect, it } from "vitest";
import type { ImmichAvailabilityState } from "../../immich/immich-availability";
import { createTranslator } from "../i18n/translator";
import { findButtonNamed } from "../testing/by-role";
import { mountWithTranslator } from "../testing/mount-with-translator";
import ImmichBox from "./ImmichBox.svelte";

let unmounts: (() => void)[] = [];
afterEach(() => {
  for (const unmount of unmounts) unmount();
  unmounts = [];
});

function mountBox(state: ImmichAvailabilityState) {
  const calls: string[] = [];
  const box = mountWithTranslator(
    ImmichBox,
    {
      state,
      onOpen: () => calls.push("open"),
      onSettings: () => calls.push("settings"),
    },
    { current: createTranslator("en") },
  );
  unmounts.push(box.destroy);
  const button = (label: string) => findButtonNamed(box.target, label);
  return { target: box.target, calls, button };
}

describe("ImmichBox", () => {
  it.each([[{ kind: "checking" }], [{ kind: "notSetUp" }]] as const)(
    "is hidden while Immich is %o",
    (state) => {
      const { target } = mountBox(state);

      expect(target.querySelector(".box")).toBeNull();
      expect(target.textContent.trim()).toBe("");
    },
  );

  it("opens Immich when available", () => {
    const { target, calls, button } = mountBox({
      kind: "available",
      version: "3.3.1",
      albumCount: 2,
      missingPermissions: [],
    });

    expect(target.textContent).toContain("From Immich");
    button("Open Immich")?.click();
    expect(calls).toEqual(["open"]);
  });

  it("greys Open Immich out offline and says why", () => {
    const { target, button } = mountBox({ kind: "offline" });

    expect(target.textContent).toContain("Offline — Immich needs a connection");
    expect(button("Open Immich")?.disabled).toBe(true);
  });

  it("names a problem and leads to the settings", () => {
    const { target, calls, button } = mountBox({ kind: "keyRejected" });

    expect(target.textContent).toContain("Immich rejects the server's key.");
    expect(button("Open Immich")).toBeUndefined();
    button("Settings")?.click();
    expect(calls).toEqual(["settings"]);
  });
});
