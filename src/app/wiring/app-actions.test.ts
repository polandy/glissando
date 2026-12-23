import { describe, expect, it } from "vitest";
import { FakeScheduler } from "../../ui-kit/testing/fake-scheduler";
import { createTranslator } from "../i18n/translator";
import { Toaster } from "../toast/toaster";
import { createAppActions } from "./app-actions";

function setUp() {
  const toaster = new Toaster(new FakeScheduler());
  const actions = createAppActions(
    {
      pwa: { install: async () => {}, reload: () => {} },
      toaster,
      frameCardPreference: { setShown: () => {} },
      reportError: () => {},
      appAddress: "https://glissando.example",
    },
    createTranslator("en").t,
    () => {},
  );
  return { actions, toaster };
}

describe("createFailed", () => {
  it("keeps the retry while the wizard's music step is shown", () => {
    const { actions, toaster } = setUp();
    actions.createFailed(() => {});

    toaster.follow({ screen: "import", step: "music" });

    expect(toaster.current?.action?.label).toBe("Try again");
  });

  it.each([{ screen: "start" }, { screen: "import", step: "pictures" }] as const)(
    "ends the retry when the music step is left for $screen $step",
    (route) => {
      const { actions, toaster } = setUp();
      actions.createFailed(() => {});

      toaster.follow(route);

      expect(toaster.current).toBeNull();
    },
  );
});
