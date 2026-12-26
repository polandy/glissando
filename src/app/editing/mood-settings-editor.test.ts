import { describe, expect, it } from "vitest";
import { setUp } from "./editor-test-harness";

async function ownSettings() {
  const context = await setUp();
  context.editor.mood.setTransition("push-left");
  context.editor.mood.setMotion("strong");
  context.editor.mood.setSeconds(9);
  const stored = async () => {
    await context.editor.settled();
    return context.store.getSlideshow("show");
  };
  return { ...context, stored };
}

describe("MoodSettingsEditor, transitions and motion", () => {
  it("resets transition and motion in one undoable edit", async () => {
    const { editor, toaster, stored } = await ownSettings();

    editor.mood.resetStyle();

    const reset = await stored();
    expect(reset).not.toHaveProperty("transition");
    expect(reset).not.toHaveProperty("motion");
    expect(reset.secondsPerPicture).toBe(9);
    expect(toaster.current?.text).toBe("Deine Einstellungen stehen wieder auf Automatisch");

    toaster.act();

    expect(await stored()).toMatchObject({ transition: "push-left", motion: "strong" });
  });

  it("undo after leaving a mood restores the mood and the former own settings", async () => {
    const { editor, toaster, stored } = await ownSettings();
    editor.mood.set("lively");
    const before = await stored();

    editor.mood.setMotion("none");

    const left = await stored();
    expect(left).not.toHaveProperty("mood");
    expect(left).toMatchObject({ motion: "none", transition: "alternate", secondsPerPicture: 3 });
    expect(toaster.current?.text).toBe(
      "Keine Stimmung ist an. Alles andere bleibt wie bei „Lebhaft“.",
    );

    toaster.act();

    expect({ ...(await stored()), revision: before.revision }).toEqual(before);
  });

  it("stores nothing for the choice already in force", async () => {
    const { editor, toaster, store } = await setUp();
    editor.mood.set("calm");
    await editor.settled();
    const calls = store.calls.length;

    editor.mood.setTransition("crossfade");
    editor.mood.setMotion("gentle");
    editor.mood.resetStyle();

    expect(store.calls.length).toBe(calls);
    expect(toaster.current).toBeNull();
  });

  it("ends the reset's undo once a transition is chosen again", async () => {
    const { editor, toaster } = await ownSettings();
    editor.mood.resetStyle();

    editor.mood.setTransition("cut");

    expect(toaster.current).toBeNull();
  });
});
