import "../../../styles/tokens.css";
import "../../../styles/base.css";
import { flushSync, tick } from "svelte";
import type { ListedLinkCopy } from "../../../server-library/http-link-list-client";
import { createTranslator, type Language } from "../../i18n/translator";
import { BUILD, STATE } from "../../settings/testing/settings-sheet-harness";
import { buttonNamed, findButtonNamed } from "../../testing/by-role";
import { mountWithTranslator } from "../../testing/mount-with-translator";
import { Toaster } from "../../toast/toaster";
import { newsOnDevice } from "../../whatsnew/testing/start-with-news";
import { linkListPorts } from "./link-list-ports";
import LinksHost from "./LinksHost.svelte";

let destroy = () => {};

export function unmountLinks(): void {
  destroy();
  destroy = () => {};
}

const nothing = () => undefined;

/** The settings sheet over a fake server; `open` leads to its Links step. */
export function mountLinks(
  links: readonly ListedLinkCopy[],
  {
    shown = true,
    language = "de" as Language,
    /** What the app's toast says as the settings open. */
    toastBefore = null as string | null,
    ...options
  }: Parameters<typeof linkListPorts>[1] & {
    shown?: boolean;
    language?: Language;
    toastBefore?: string | null;
  } = {},
) {
  const ports = linkListPorts(links, options);
  const toaster = new Toaster(ports.scheduler);
  if (toastBefore !== null) toaster.show({ text: toastBefore, tone: "info" });
  let closes = 0;
  const { target, destroy: unmount } = mountWithTranslator(
    LinksHost,
    {
      sheet: {
        state: STATE,
        build: BUILD,
        whatsNew: newsOnDevice(BUILD.version, null, []).whatsNew,
        updateWaiting: false,
        workUnfinished: false,
        immich: { kind: "notSetUp" as const },
        serverOn: shown,
        screenShortEdge: 1280,
        frameCardShown: true,
        ...{ onUpdate: nothing, onCheckImmich: nothing, onSaveAll: nothing, onReload: nothing },
        ...{ onTheme: nothing, onLanguage: nothing, onPlaybackQuality: nothing },
        ...{ onSetUpFrame: nothing, onFrameCardShown: nothing },
      },
      shown,
      reachability: ports.reachability,
      newSession: ports.newSession,
      toaster,
      onClose: () => (closes += 1),
    },
    { current: createTranslator(language) },
  );
  destroy = unmount;

  const sheet = () => {
    const found = target.querySelector("dialog");
    if (found === null) throw new Error("the settings are not open");
    return found;
  };
  /** Every answer asked for has arrived and shows. */
  const settle = async () => {
    await ports.api.settled();
    await tick();
    await tick();
    flushSync();
  };
  const entry = () =>
    [...sheet().querySelectorAll("button")].find((button) =>
      button.textContent.includes(createTranslator(language).t("links.entry")),
    );
  const press = async (name: string) => {
    buttonNamed(sheet(), name).click();
    await settle();
  };
  const openStep = () => {
    entry()?.click();
    flushSync();
  };
  const confirm = () => sheet().querySelector("dialog");
  const texts = (selector: string) =>
    [...sheet().querySelectorAll(selector)].map((node) =>
      node.textContent.replace(/\s+/g, " ").trim(),
    );
  return {
    ...ports,
    ...{ sheet, settle, entry, openStep, press, confirm, texts },
    closes: () => closes,
    button: (name: string) => buttonNamed(sheet(), name),
    hasButton: (name: string) => findButtonNamed(sheet(), name) !== undefined,
    open: async () => {
      openStep();
      await settle();
    },
    titles: () => texts("li h3"),
    toast: () => sheet().querySelector<HTMLElement>(".toast"),
    /** Confirms "Turn off the link?" for the link so titled and waits for the answer. */
    turnOff: async (title: string) => {
      await press(`Link zu „${title}“ ausschalten`);
      confirm()?.querySelector<HTMLButtonElement>(".danger")?.click();
      await settle();
    },
    /** The rows' titles once every turned-off row has faded and left. */
    leftTitles: async () => {
      await fadedRowsGone(sheet());
      return texts("li h3");
    },
  };
}

/** Resolves as the last leaving row is taken out; Svelte makes a row inert while it fades. */
function fadedRowsGone(root: HTMLElement): Promise<void> {
  const isGone = () => root.querySelector("li[inert]") === null;
  return new Promise((resolve) => {
    if (isGone()) {
      resolve();
      return;
    }
    const observer = new MutationObserver(() => {
      if (!isGone()) return;
      observer.disconnect();
      resolve();
    });
    observer.observe(root, { childList: true, subtree: true });
  });
}
