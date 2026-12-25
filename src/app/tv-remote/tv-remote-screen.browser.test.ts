import "../../styles/tokens.css";
import "../../styles/base.css";
import { flushSync, tick } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { FakeScheduler } from "../../ui-kit/testing/fake-scheduler";
import TvRemoteRoute from "../routes/TvRemoteRoute.svelte";
import { buttonNamed, findButtonNamed } from "../testing/by-role";
import { mountWithTranslator } from "../testing/mount-with-translator";
import { Toaster } from "../toast/toaster";
import { fakeTvRemotes, REMOTE } from "./testing/fake-remote-api";

// A generated 1×1 pixel stands in for the cover.
const PIXEL = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const MAIN_CONTROLS = ["Vorheriges Bild", "Pause", "Nächstes Bild"];
const LOST = "Die Verbindung zum Fernseher ist weg. Neuer Versuch …";
const ENDED = "Der Fernseher zeigt diese Diashow nicht mehr.";
const NOT_ARRIVED = "Das ist nicht beim Fernseher angekommen.";

const cleanUps: (() => void)[] = [];
afterEach(() => {
  for (const cleanUp of cleanUps.splice(0)) cleanUp();
  document.documentElement.removeAttribute("data-theme");
});

function remote({ hasMusic = true, held = true, title = "Mountain hike" } = {}) {
  const parts = fakeTvRemotes();
  if (!held) parts.holder.forget(REMOTE.secret);
  const toaster = new Toaster(new FakeScheduler());
  let backs = 0;
  const { target, destroy } = mountWithTranslator(TvRemoteRoute, {
    slideshowId: REMOTE.slideshowId,
    title,
    coverUrl: PIXEL,
    hasMusic,
    tvRemotes: parts.remotes,
    toaster,
    onBack: () => (backs += 1),
    onError: (error: unknown) => {
      throw error;
    },
  });
  cleanUps.push(destroy);
  const text = () => {
    flushSync();
    return (target.textContent ?? "").replace(/\s+/g, " ");
  };
  const button = (name: string) => {
    flushSync();
    return buttonNamed(target, name);
  };
  const press = async (name: string) => {
    button(name).click();
    await parts.api.answered;
    await tick();
  };
  const slider = (name: string) => {
    flushSync();
    return target.querySelector<HTMLInputElement>(`input[aria-label="${name}"]`);
  };
  const drag = (name: string, value: number) => {
    const input = slider(name);
    if (input === null) throw new Error(`no slider named "${name}"`);
    input.value = String(value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    const whileHeld = [...parts.api.commands];
    input.dispatchEvent(new Event("change", { bubbles: true }));
    return whileHeld;
  };
  const notice = (role: "status" | "alert") => {
    flushSync();
    return target.querySelector(`.notice[role="${role}"]`)?.textContent ?? "";
  };
  const controlsOff = () =>
    [...MAIN_CONTROLS.map((name) => button(name)), slider("Position")].every(
      (control) => control?.disabled === true,
    );
  const accents = () => {
    flushSync();
    return [...target.querySelectorAll(".btn.primary")].map(
      (accent) => accent.getAttribute("aria-label") ?? accent.textContent.trim(),
    );
  };
  const read = { text, button, slider, notice, controlsOff, accents, backs: () => backs };
  return { ...parts, ...read, target, destroy, toaster, press, drag };
}

describe("The TV's remote in the app (app/TV_REMOTE_SCREEN.md)", () => {
  it("connecting: says so, its controls off", () => {
    const { text, button, slider } = remote();

    expect(text()).toContain("Verbinde mit dem Fernseher …");
    expect(text()).not.toContain("Läuft auf Fernseher");
    expect(button("Abspielen").disabled).toBe(true);
    expect(button("Nächstes Bild").disabled).toBe(true);
    expect(slider("Position")?.disabled).toBe(true);
  });

  it("showing: names the TV, the library's title and the picture, and runs on with the TV", () => {
    const { api, text, slider, pass, accents, target } = remote();

    api.shows();

    expect(text()).toContain("Läuft auf Fernseher KXQM");
    expect(target.querySelector("h1")?.textContent).toBe("Mountain hike");
    expect(text()).toContain("Bild 19 von 80 · Läuft");
    expect(slider("Position")?.getAttribute("aria-valuetext")).toBe("1:30");
    expect(accents()).toEqual(["Pause"]);
    pass(2000);
    expect(slider("Position")?.getAttribute("aria-valuetext")).toBe("1:32");
  });

  it("paused: offers Play and stands still", () => {
    const { api, text, accents, slider, pass } = remote();

    api.shows({ playing: false });
    pass(2000);
    expect(text()).toContain("Bild 19 von 80 · Pausiert");
    expect(accents()).toEqual(["Abspielen"]);
    expect(slider("Position")?.getAttribute("aria-valuetext")).toBe("1:30");
  });

  it("finished: Start over is the accent, and Play starts over too", async () => {
    const { api, text, accents, press } = remote();

    api.shows({ playing: false, ended: true });

    expect(text()).toContain("Bild 19 von 80 · Zu Ende");
    expect(accents()).toEqual(["Von vorn"]);
    await press("Von vorn");
    await press("Abspielen");
    expect(api.commands).toEqual([{ type: "restart" }, { type: "restart" }]);
  });

  it("lost: warns with its controls off until the stream is back", () => {
    const { api, text, notice, controlsOff, button } = remote();
    api.shows();
    const before = button("Pause").getBoundingClientRect().top;
    api.tell({ type: "lost" });
    expect(notice("status")).toContain(LOST);
    expect(text()).toContain("Verbinde mit dem Fernseher …");
    expect(button("Pause").getBoundingClientRect().top).toBe(before);
    expect(controlsOff()).toBe(true);
    api.shows();
    expect(button("Pause").disabled).toBe(false);
    expect(notice("status")).toBe("");
  });

  it("ended: says so with one button back to the slideshow, and forgets the secret", async () => {
    const { api, notice, press, target, holder, awake, backs } = remote();
    api.shows();

    api.tell({ type: "end" });

    expect(notice("status")).toContain(ENDED);
    expect(findButtonNamed(target, "Pause")).toBeUndefined();
    expect(target.querySelectorAll("main button")).toHaveLength(1);
    expect(holder.heldFor(REMOTE.slideshowId)).toBeNull();
    expect(awake.held).toBe(false);
    await press("Zurück zur Diashow");
    expect(backs()).toBe(1);
  });

  it("TV away: says where to carry on, its controls off and its position still", () => {
    const { api, text, notice, controlsOff, slider, pass } = remote();
    api.shows();

    api.tell({ type: "tv", present: false });
    pass(2000);

    expect(slider("Position")?.getAttribute("aria-valuetext")).toBe("1:30");
    expect(text()).toContain("Der Fernseher ist nicht da");
    expect(text()).not.toContain("Läuft");
    expect(notice("status")).toContain("Der Fernseher hat seine Seite geschlossen.");
    expect(controlsOff()).toBe(true);
  });

  it("needs OK on the TV: asks for it, the controls still on", () => {
    const { api, notice, button } = remote();

    api.shows({ needsTvOk: true, playing: false });
    expect(notice("status")).toContain("Drück einmal OK auf der Fernbedienung des Fernsehers");
    expect(button("Abspielen").disabled).toBe(false);
  });

  it("command failed: says so with the controls in place, and Erneut versuchen sends it again", async () => {
    const { api, notice, press, button } = remote();
    api.shows();
    api.failure = "failed";
    const before = button("Pause").getBoundingClientRect().top;

    await press("Pause");
    expect(notice("alert")).toContain(NOT_ARRIVED);
    expect(button("Pause").getBoundingClientRect().top).toBe(before);
    api.failure = null;
    await press("Erneut versuchen");

    expect(api.commands).toEqual([{ type: "pause" }, { type: "pause" }]);
    expect(notice("alert")).toBe("");
  });

  it("previous, play and next send their commands", async () => {
    const { api, press } = remote();
    api.shows({ playing: false });

    for (const name of ["Vorheriges Bild", "Abspielen", "Nächstes Bild"]) await press(name);
    expect(api.commands).toEqual([{ type: "previous" }, { type: "play" }, { type: "next" }]);
  });

  it("the position slider seeks, and the volume slider sets the music, once let go", () => {
    const { api, drag } = remote();
    api.shows();

    expect(drag("Position", 120)).toEqual([]);
    drag("Musiklautstärke", 40);

    expect(api.commands).toEqual([
      { type: "seek", value: 120 },
      { type: "volume", value: 0.4 },
    ]);
  });

  it("hides the volume without music", () => {
    const { api, slider } = remote({ hasMusic: false });
    api.shows();

    expect(slider("Position")).not.toBeNull();
    expect(slider("Musiklautstärke")).toBeNull();
  });

  it("Trennen ends the session and says so", async () => {
    const { api, press, holder, toaster, backs } = remote();
    api.shows();

    await press("Trennen");
    // The server ends the stream too, which changes nothing any more.
    api.tell({ type: "end" });

    expect(api.commands).toEqual([{ type: "disconnect" }]);
    expect(api.closed).toBe(true);
    expect(holder.heldFor(REMOTE.slideshowId)).toBeNull();
    expect(backs()).toBe(1);
    expect(toaster.current?.text).toBe("Getrennt. Der Fernseher zeigt wieder seinen Code.");
  });

  it("Trennen that did not arrive stays, and Erneut versuchen disconnects", async () => {
    const { api, press, notice, holder, backs } = remote();
    api.shows();
    api.failure = "failed";

    await press("Trennen");
    expect(notice("alert")).toContain(NOT_ARRIVED);
    expect(holder.heldFor(REMOTE.slideshowId)).toEqual(REMOTE);
    expect(backs()).toBe(0);
    api.failure = null;
    await press("Erneut versuchen");

    expect(backs()).toBe(1);
  });

  it("leaving closes the stream and keeps the session and the held secret", () => {
    const { api, holder, awake, destroy } = remote();
    api.shows();
    expect(awake.held).toBe(true);

    destroy();

    expect(api.closed).toBe(true);
    expect(awake.held).toBe(false);
    expect(api.commands).toEqual([]);
    expect(holder.heldFor(REMOTE.slideshowId)).toEqual(REMOTE);
  });

  it("goes to the slideshow's screen when no secret is held", () => {
    expect(remote({ held: false }).backs()).toBe(1);
  });

  it.each(["light", "dark"])(
    "fits a phone without sideways scrolling, its main buttons 56 px, %s",
    async (theme) => {
      document.documentElement.setAttribute("data-theme", theme);
      const { api, button } = remote({ title: `Sommer ${"Donaudampfschifffahrt".repeat(3)}` });
      api.shows({ needsTvOk: true });

      for (const [width, height] of [
        [320, 640],
        [412, 915],
      ] as const) {
        await page.viewport(width, height);
        const root = document.documentElement;
        expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
        for (const name of MAIN_CONTROLS) {
          const box = button(name).getBoundingClientRect();
          expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(56);
          expect(box.right).toBeLessThanOrEqual(root.clientWidth);
        }
      }
    },
  );
});
