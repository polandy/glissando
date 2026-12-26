import { expect, it } from "vitest";
import { FakeScheduler } from "../../ui-kit/testing/fake-scheduler";
import { createTranslator } from "../i18n/translator";
import { Toaster } from "../toast/toaster";
import { linkToasts } from "./link-toasts";

const rig = () => {
  const toaster = new Toaster(new FakeScheduler());
  return { toaster, toasts: linkToasts(toaster, createTranslator("en").t) };
};

it("ends the failure's toast and its Retry once the list is left", () => {
  const { toaster, toasts } = rig();

  toasts.notTurnedOff(() => undefined);
  toaster.follow({ screen: "links" });
  expect(toaster.current).toMatchObject({ tone: "error", action: { label: "Retry" } });
  toaster.follow({ screen: "settings" });

  expect(toaster.current).toBeNull();
});

it("tells a failure that arrives after the list was left, without Retry", () => {
  const { toaster, toasts } = rig();

  toasts.notTurnedOff(null);

  expect(toaster.current).toEqual({
    text: "Link not turned off. It still works.",
    tone: "error",
  });
});
