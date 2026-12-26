import { describe, expect, it } from "vitest";
import {
  installOffer,
  statusBarView,
  type StatusBarState,
  type StatusBarView,
} from "./status-bar-view";

/** A secure, plain browser tab with nothing to offer. */
const TAB: StatusBarState = {
  secureContext: true,
  installed: false,
  installPromptAvailable: false,
  installGuide: null,
  hintDismissed: false,
  storageRefused: false,
  updateWaiting: false,
  online: true,
  workUnfinished: false,
};

const statusCases: readonly {
  readonly rule: string;
  readonly state: Partial<StatusBarState>;
  readonly status: StatusBarView["status"];
}[] = [
  { rule: "a secure tab is offline and stored", state: {}, status: "offline" },
  {
    rule: "an insecure context is online only",
    state: { secureContext: false },
    status: "insecure",
  },
  {
    rule: "insecure wins over a refused storage",
    state: { secureContext: false, storageRefused: true },
    status: "insecure",
  },
  {
    rule: "a refused storage is not stored permanently",
    state: { storageRefused: true },
    status: "storageRefused",
  },
  { rule: "running installed is installed", state: { installed: true }, status: "installed" },
  {
    rule: "running installed wins over a refused storage",
    state: { installed: true, storageRefused: true },
    status: "installed",
  },
  {
    rule: "a waiting version held back by unfinished work says what to finish first",
    state: { updateWaiting: true, workUnfinished: true },
    status: "updateHeld",
  },
  {
    rule: "unfinished work without a waiting version changes nothing",
    state: { workUnfinished: true },
    status: "offline",
  },
  {
    rule: "a waiting version says a new version is ready",
    state: { updateWaiting: true },
    status: "updateReady",
  },
  {
    rule: "a waiting version wins over every other status",
    state: { updateWaiting: true, installed: true, storageRefused: true, secureContext: false },
    status: "updateReady",
  },
];

const actionCases: readonly {
  readonly rule: string;
  readonly state: Partial<StatusBarState>;
  readonly action: StatusBarView["action"];
}[] = [
  { rule: "nothing to offer shows no action", state: {}, action: { kind: "none" } },
  {
    rule: "an insecure context explains why",
    state: { secureContext: false },
    action: { kind: "why" },
  },
  {
    rule: "an insecure context offers no installing",
    state: { secureContext: false, installGuide: "ios" },
    action: { kind: "why" },
  },
  {
    rule: "a waiting version offers a reload",
    state: { updateWaiting: true },
    action: { kind: "reload" },
  },
  {
    rule: "a waiting version offers no reload while an import, an export or a selection would be lost",
    state: { updateWaiting: true, workUnfinished: true },
    action: { kind: "none" },
  },
  {
    rule: "unfinished work without a waiting version leaves the install hint",
    state: { workUnfinished: true, installPromptAvailable: true },
    action: { kind: "installPrompt", dismissible: true },
  },
  {
    rule: "a waiting version wins over the install hint",
    state: { updateWaiting: true, installPromptAvailable: true, storageRefused: true },
    action: { kind: "reload" },
  },
  {
    rule: "the browser's install prompt is offered with a hide button",
    state: { installPromptAvailable: true },
    action: { kind: "installPrompt", dismissible: true },
  },
  {
    rule: "the browser's install prompt wins over a guide",
    state: { installPromptAvailable: true, installGuide: "mac-safari" },
    action: { kind: "installPrompt", dismissible: true },
  },
  {
    rule: "a browser without a prompt gets its guide",
    state: { installGuide: "ios" },
    action: { kind: "installGuide", guide: "ios", dismissible: true },
  },
  {
    rule: "a hidden hint stays hidden",
    state: { installGuide: "ios", hintDismissed: true },
    action: { kind: "none" },
  },
  {
    rule: "a refused storage offers how to keep it safe, with the install offer",
    state: { installGuide: "ios", hintDismissed: true, storageRefused: true },
    action: { kind: "keepSafe", offer: { kind: "installGuide", guide: "ios" } },
  },
  {
    rule: "a refused storage offers how to keep it safe without an install offer",
    state: { storageRefused: true },
    action: { kind: "keepSafe", offer: null },
  },
  {
    rule: "running installed offers no installing",
    state: { installed: true, installPromptAvailable: true, installGuide: "ios" },
    action: { kind: "none" },
  },
];

describe("statusBarView", () => {
  it.each(statusCases)("status: $rule", ({ state, status }) => {
    expect(statusBarView({ ...TAB, ...state }).status).toBe(status);
  });

  it.each(actionCases)("action: $rule", ({ state, action }) => {
    expect(statusBarView({ ...TAB, ...state }).action).toEqual(action);
  });
});

describe("statusBarView without a connection", () => {
  it("says there is no connection ahead of installed and of storage refused", () => {
    for (const state of [{}, { installed: true }, { storageRefused: true }]) {
      expect(statusBarView({ ...TAB, ...state, online: false }).status).toBe("noConnection");
    }
  });

  it("shows the update and the insecure status ahead of no connection", () => {
    const offline = { ...TAB, online: false };
    expect(statusBarView({ ...offline, updateWaiting: true }).status).toBe("updateReady");
    expect(statusBarView({ ...offline, secureContext: false }).status).toBe("insecure");
  });
});

describe("installOffer", () => {
  it("is the browser's prompt where there is one", () => {
    expect(installOffer({ ...TAB, installPromptAvailable: true })).toEqual({
      kind: "installPrompt",
    });
  });

  it("is the guide where the browser has no prompt", () => {
    expect(installOffer({ ...TAB, installGuide: "firefox-android" })).toEqual({
      kind: "installGuide",
      guide: "firefox-android",
    });
  });

  it("ignores a hidden hint", () => {
    expect(installOffer({ ...TAB, installGuide: "ios", hintDismissed: true })).toEqual({
      kind: "installGuide",
      guide: "ios",
    });
  });

  it.each([
    { rule: "insecure", state: { secureContext: false, installGuide: "ios" } },
    { rule: "already installed", state: { installed: true, installPromptAvailable: true } },
    { rule: "without prompt or guide", state: {} },
  ] as const)("is none when $rule", ({ state }) => {
    expect(installOffer({ ...TAB, ...state })).toBeNull();
  });
});
