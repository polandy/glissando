import { afterEach, describe, expect, it } from "vitest";
import { mountWithTranslator } from "../testing/mount-with-translator";
import type { SongVolumeBadge } from "./playlist-view";
import VolumeBadge from "./VolumeBadge.svelte";

let unmounts: (() => void)[] = [];
afterEach(() => {
  for (const unmount of unmounts) unmount();
  unmounts = [];
});

function mount(badge: SongVolumeBadge): HTMLElement {
  const mounted = mountWithTranslator(VolumeBadge, { badge });
  unmounts.push(mounted.destroy);
  return mounted.target;
}

const placeOf = (target: HTMLElement) => target.firstElementChild?.getBoundingClientRect();

describe("VolumeBadge", () => {
  it("takes the same place while measuring, with an own volume and once levelled", () => {
    const measuring = placeOf(mount({ kind: "measuring" }));
    const own = placeOf(mount({ kind: "own", ownDb: 12 }));
    const levelled = placeOf(mount({ kind: "none", holdsPlace: true }));

    expect(measuring?.height).toBeGreaterThan(0);
    for (const place of [own, levelled]) {
      expect([place?.width, place?.height]).toEqual([measuring?.width, measuring?.height]);
    }
  });

  it("takes no place for a song that is never measured", () => {
    expect(mount({ kind: "none" }).children).toHaveLength(0);
  });
});
