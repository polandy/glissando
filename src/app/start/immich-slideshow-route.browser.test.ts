import { flushSync } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import { ServerLibraryUnavailableError } from "../../server-library/server-library-client";
import { FakeImmichClient, photo } from "../../immich/testing/fake-immich-client";
import { ImmichBrowser } from "../immich/immich-browser";
import { until } from "../immich/testing/immich-route-harness";
import { SERVER_HOME } from "../import/import-session-types";
import { CREATED_AT, sessionWith } from "../import/testing/import-session-fixtures";
import type { Route } from "../navigation/route";
import { buttonNamed } from "../testing/by-role";
import { mountWithTranslator } from "../testing/mount-with-translator";
import { ImmichSlideshowFlow } from "./immich-slideshow-flow";
import ImmichSlideshowRoute from "./ImmichSlideshowRoute.svelte";

const PHONES = [
  { width: 320, height: 640 },
  { width: 412, height: 915 },
];
const IMMICH_FOR_NEW: Route = { screen: "immich", opened: null, slideshowId: null };
const NOT_ANSWERING = "Die Diashow wurde nicht erstellt. Dein Glissando-Server antwortet nicht.";

let destroy: (() => void) | null = null;
afterEach(() => {
  destroy?.();
  destroy = null;
  document.documentElement.removeAttribute("data-theme");
});

/** The browser for a new slideshow on the server, two pictures selected. */
function mountSelected(createOnServer: (slideshow: StoredSlideshow) => Promise<StoredSlideshow>) {
  const created: StoredSlideshow[] = [];
  const shown: string[] = [];
  const flow = new ImmichSlideshowFlow({
    navigator: { route: IMMICH_FOR_NEW, open: () => {}, backTo: () => {} },
    toaster: { show: () => {} },
    madeText: () => "made",
    openLabel: () => "open",
    failedText: () => "not answering",
    library: { takeFromImmich: () => Promise.resolve() },
    newIntake: () => sessionWith().session.intake,
    newId: () => "new",
    now: () => CREATED_AT,
    language: () => "de",
    automaticTitle: () => Promise.resolve("Juli 2025"),
    createOnServer: (slideshow) => {
      created.push(slideshow);
      return createOnServer(slideshow);
    },
    chooseSong: () => {},
    show: (slideshowId) => void shown.push(slideshowId),
    reportError: (error) => {
      throw error;
    },
  });
  flow.open(SERVER_HOME);
  const client = new FakeImmichClient();
  const browser = new ImmichBrowser({ client, reportUnavailable: () => undefined });
  browser.selection.toggle(photo("lake"));
  browser.selection.toggle(photo("hill"));
  const mounted = mountWithTranslator(ImmichSlideshowRoute, {
    flow,
    browser,
    opened: null,
    missingPermissions: [],
    thumbnailUrl: (id: string) => `data:,${id}`,
    faceUrl: (id: string) => `data:,face-${id}`,
    onBack: () => {},
    onOpenAlbum: () => {},
    onOpenPerson: () => {},
    onError: (error: unknown) => {
      throw error;
    },
    onReload: () => {},
    observeEnd: () => () => {},
  });
  destroy = mounted.destroy;
  return { flow, browser, target: mounted.target, created, shown };
}

const unanswered = () => Promise.reject(new ServerLibraryUnavailableError("POST /api/library"));

describe("ImmichSlideshowRoute", () => {
  it("keeps the selection and offers to try again when the Glissando server does not answer", async () => {
    const { flow, browser, target, created } = mountSelected(unanswered);

    buttonNamed(target, "2 hinzufügen").click();
    await until(flow, (state) => state.serverDown);
    flushSync();

    const alert = target.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain(NOT_ANSWERING);
    expect(browser.selection.count).toBe(2);
    expect(buttonNamed(target, "2 hinzufügen").disabled).toBe(false);

    buttonNamed(target, "Erneut versuchen").click();
    await until(flow, (state) => !state.creating);
    expect(created).toHaveLength(2);
    expect(created[0]?.pictures).toHaveLength(2);
    expect(created[1]?.pictures.map((picture) => picture.immichAssetId)).toEqual(
      created[0]?.pictures.map((picture) => picture.immichAssetId),
    );
  });

  it("takes the notice away with the selection, also for the next pick", async () => {
    const { flow, browser, target } = mountSelected(unanswered);
    buttonNamed(target, "2 hinzufügen").click();
    await until(flow, (state) => state.serverDown);
    flushSync();
    expect(target.querySelector('[role="alert"]')).not.toBeNull();

    buttonNamed(target, "Auswahl entfernen").click();
    flushSync();

    expect(target.querySelector('[role="alert"]')).toBeNull();
    browser.selection.toggle(photo("lake"));
    flushSync();
    expect(buttonNamed(target, "1 hinzufügen").disabled).toBe(false);
    expect(target.querySelector('[role="alert"]')).toBeNull();
  });

  it("holds the confirm button busy while the slideshow is made", async () => {
    const answer = Promise.withResolvers<StoredSlideshow>();
    const { flow, target, created, shown } = mountSelected(() => answer.promise);

    buttonNamed(target, "2 hinzufügen").click();
    await until(flow, (state) => state.creating);
    flushSync();
    const confirm = buttonNamed(target, "2 hinzufügen");
    expect(confirm.disabled).toBe(true);
    expect(confirm.getAttribute("aria-busy")).toBe("true");
    expect(confirm.querySelector(".ring")).not.toBeNull();
    confirm.click();

    answer.resolve({ ...(created[0] as StoredSlideshow), id: "on-server" }); // cast: made above
    await until(flow, (state) => !state.creating);
    expect(created).toHaveLength(1);
    expect(shown).toEqual(["on-server"]);
  });

  it.each(["light", "dark"])(
    "shows the error notice without sideways scrolling on a phone, %s",
    async (theme) => {
      document.documentElement.setAttribute("data-theme", theme);
      const { flow, target } = mountSelected(unanswered);
      buttonNamed(target, "2 hinzufügen").click();
      await until(flow, (state) => state.serverDown);
      flushSync();
      expect(target.textContent).toContain(NOT_ANSWERING);

      for (const { width, height } of PHONES) {
        await page.viewport(width, height);
        const root = document.documentElement;
        expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
        const past = [...target.querySelectorAll('[role="alert"] *')].filter(
          (element) => element.getBoundingClientRect().right > root.clientWidth + 0.5,
        );
        expect(past).toEqual([]);
      }
    },
  );
});
