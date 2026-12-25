import { describe, expect, it } from "vitest";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import { MemoryLibraryStore } from "../../library/testing/memory-store";
import { ServerLibraryUnavailableError } from "../../server-library/server-library-client";
import { FakeScheduler } from "../../ui-kit/testing/fake-scheduler";
import { CREATED_AT, immichPhoto, sessionWith } from "../import/testing/import-session-fixtures";
import { DEVICE_HOME, SERVER_HOME } from "../import/import-session-types";
import { START_ROUTE, type Route } from "../navigation/route";
import { Toaster } from "../toast/toaster";
import { ImmichSlideshowFlow, type ImmichSlideshowState } from "./immich-slideshow-flow";
import { NewSlideshowFlow } from "./new-slideshow-flow";
import type { NewSlideshowState } from "./new-slideshow-state";

const PHOTOS = [
  immichPhoto("lake", "2025-07-12T10:00:00Z"),
  immichPhoto("hill", "2025-07-13T10:00:00Z"),
];
const IMMICH_FOR_NEW: Route = { screen: "immich", opened: null, slideshowId: null };

/** The flow over a real library flow and real intakes; `createOnServer` answers as given. */
function setUp(createOnServer: (slideshow: StoredSlideshow) => Promise<StoredSlideshow>) {
  const store = new MemoryLibraryStore();
  const navigator = {
    route: START_ROUTE,
    opened: [] as Route[],
    wentBackTo: [] as Route[],
    open(route: Route) {
      this.opened.push(route);
      this.route = route;
    },
    backTo(route: Route) {
      this.wentBackTo.push(route);
      this.route = route;
    },
  };
  const songsChosen: string[] = [];
  const serverSongs: string[] = [];
  const shown: string[] = [];
  const errors: unknown[] = [];
  const onDevice: StoredSlideshow[] = [];
  const onServer: StoredSlideshow[] = [];
  let ids = 0;
  const newIntake = () => sessionWith(store).session.intake;
  const common = {
    newId: () => `show-${(ids += 1)}`,
    now: () => CREATED_AT,
    language: () => "en",
    automaticTitle: () => Promise.resolve("July 2025"),
    reportError: (error: unknown) => void errors.push(error),
  };
  const library = new NewSlideshowFlow({
    ...common,
    newIntake,
    store,
    navigator,
    chooseSong: (slideshowId) => void songsChosen.push(slideshowId),
    created: (slideshow) => {
      onDevice.push(slideshow);
      return Promise.resolve();
    },
    toaster: new Toaster(new FakeScheduler()),
    madeText: () => "made",
    openLabel: () => "open",
    deleteAbandonedMedia: () => {},
    log: (error) => void errors.push(error),
  });
  const libraryStates: NewSlideshowState[] = [];
  library.subscribe((state) => libraryStates.push(state));
  const toaster = new Toaster(new FakeScheduler());
  const flow = new ImmichSlideshowFlow({
    ...common,
    navigator,
    library,
    toaster,
    madeText: () => "made",
    openLabel: () => "open",
    failedText: () => "not answering",
    newIntake,
    createOnServer: (slideshow) => {
      onServer.push(slideshow);
      return createOnServer(slideshow);
    },
    chooseSong: (slideshowId) => void serverSongs.push(slideshowId),
    show: (slideshowId) => void shown.push(slideshowId),
  });
  const states: ImmichSlideshowState[] = [];
  flow.subscribe((state) => states.push(state));
  return {
    flow,
    toaster,
    store,
    navigator,
    songsChosen,
    serverSongs,
    shown,
    errors,
    onDevice,
    onServer,
    states,
    libraryStates,
  };
}

const SETTINGS: Route = { screen: "settings" };

const asCreated = (slideshow: StoredSlideshow) =>
  Promise.resolve({ ...slideshow, id: "on-server" });

describe("ImmichSlideshowFlow", () => {
  it("makes a server slideshow from Immich pictures when a Glissando server is on", async () => {
    const { flow, navigator, store, onServer, serverSongs, songsChosen, shown, states } =
      setUp(asCreated);
    flow.open(SERVER_HOME);
    expect(navigator.opened).toEqual([IMMICH_FOR_NEW]);

    await flow.take(PHOTOS);

    expect(onServer).toHaveLength(1);
    expect(onServer[0]?.title).toBe("July 2025");
    expect(onServer[0]?.songs).toEqual([]);
    expect(onServer[0]?.pictures.map((picture) => picture.immichAssetId)).toEqual(["lake", "hill"]);
    expect(serverSongs).toEqual(["on-server"]);
    expect(shown).toEqual(["on-server"]);
    expect(states.at(-1)).toEqual({ creating: false, serverDown: false });
    expect(await store.listSlideshows()).toEqual([]);
    expect(songsChosen).toEqual([]);
  });

  it("makes a device slideshow and copies the pictures in when none is on", async () => {
    const { flow, navigator, store, onServer, onDevice, songsChosen, libraryStates } =
      setUp(asCreated);
    flow.open(DEVICE_HOME);
    navigator.route = IMMICH_FOR_NEW;

    await flow.take(PHOTOS);

    expect(navigator.wentBackTo).toEqual([START_ROUTE]);
    expect(libraryStates.some((state) => state.bringingIn)).toBe(true);
    expect(onDevice).toHaveLength(1);
    const [made] = await store.listSlideshows();
    expect(made?.id).toBe(onDevice[0]?.id);
    const first = made?.pictures[0];
    expect(first?.immichAssetId).toMatch(/^(lake|hill)$/);
    expect(await (await store.pictureBlob(first?.id ?? "")).text()).toMatch(/^display /);
    expect(songsChosen).toEqual([made?.id]);
    expect(onServer).toEqual([]);
  });

  it("keeps the selection and says so when the Glissando server does not answer", async () => {
    const { flow, shown, serverSongs, errors, states } = setUp(() =>
      Promise.reject(new ServerLibraryUnavailableError("POST /api/slideshows")),
    );
    flow.open(SERVER_HOME);
    const browsing = flow.browsing;

    await flow.take(PHOTOS);

    expect(states.at(-1)).toEqual({ creating: false, serverDown: true });
    expect(flow.browsing).toBe(browsing);
    expect(shown).toEqual([]);
    expect(serverSongs).toEqual([]);
    expect(errors).toEqual([]);
  });

  it("stays busy until the slideshow is made, and a second confirmation does nothing", async () => {
    const answer = Promise.withResolvers<StoredSlideshow>();
    const { flow, onServer, shown, states } = setUp(() => answer.promise);
    flow.open(SERVER_HOME);

    const taking = flow.take(PHOTOS);
    await flow.take(PHOTOS);
    expect(flow.state).toEqual({ creating: true, serverDown: false });
    answer.resolve({ ...(onServer[0] as StoredSlideshow), id: "on-server" }); // cast: taken above
    await taking;

    expect(onServer).toHaveLength(1);
    expect(shown).toEqual(["on-server"]);
    expect(states.map((state) => state.creating)).toEqual([false, false, true, false]);
  });

  it("reports an unexpected failure and leaves no error notice", async () => {
    const failure = new Error("the server answered nonsense");
    const { flow, errors, shown } = setUp(() => Promise.reject(failure));
    flow.open(SERVER_HOME);

    await flow.take(PHOTOS);

    expect(errors).toEqual([failure]);
    expect(shown).toEqual([]);
    expect(flow.state).toEqual({ creating: false, serverDown: false });
  });

  it("starts each visit with a selection of its own", () => {
    const { flow } = setUp(asCreated);
    flow.open(SERVER_HOME);
    const first = flow.browsing;

    flow.open(DEVICE_HOME);

    expect(flow.browsing).not.toBe(first);
    expect(flow.withVideos).toBe(true);
  });

  it("leaves the user where they went and offers the slideshow made after the browser was left", async () => {
    const answer = Promise.withResolvers<StoredSlideshow>();
    const { flow, navigator, toaster, onServer, shown } = setUp(() => answer.promise);
    flow.open(SERVER_HOME);
    const taking = flow.take(PHOTOS);
    navigator.open(SETTINGS);

    answer.resolve({ ...(onServer[0] as StoredSlideshow), id: "on-server" }); // cast: taken above
    await taking;

    expect(shown).toEqual([]);
    expect(navigator.route).toEqual(SETTINGS);
    expect(toaster.current?.text).toBe("made");
    toaster.current?.action?.run();
    expect(navigator.route).toEqual({ screen: "slideshow", slideshowId: "on-server" });
  });

  it("says by a toast that the Glissando server did not answer after the browser was left", async () => {
    const answer = Promise.withResolvers<StoredSlideshow>();
    const { flow, navigator, toaster, shown } = setUp(() => answer.promise);
    flow.open(SERVER_HOME);
    const taking = flow.take(PHOTOS);
    navigator.open(START_ROUTE);

    answer.reject(new ServerLibraryUnavailableError("POST /api/slideshows"));
    await taking;

    expect(shown).toEqual([]);
    expect(toaster.current).toEqual(
      expect.objectContaining({ text: "not answering", tone: "error" }),
    );
    expect(flow.state).toEqual({ creating: false, serverDown: false });
  });

  it("keeps a running creation busy across a new visit, which cannot start a second one", async () => {
    const answer = Promise.withResolvers<StoredSlideshow>();
    const { flow, navigator, onServer, shown } = setUp(() => answer.promise);
    flow.open(SERVER_HOME);
    const browsing = flow.browsing;
    const taking = flow.take(PHOTOS);
    navigator.open(START_ROUTE);

    flow.open(SERVER_HOME);
    expect(flow.state).toEqual({ creating: true, serverDown: false });
    expect(flow.browsing).toBe(browsing);
    const second = flow.take(PHOTOS);

    answer.resolve({ ...(onServer[0] as StoredSlideshow), id: "on-server" }); // cast: taken above
    await Promise.all([taking, second]);
    expect(onServer).toHaveLength(1);
    expect(shown).toEqual(["on-server"]);
  });

  it("tells its listeners when a server slideshow is made, wherever the user is", async () => {
    const answer = Promise.withResolvers<StoredSlideshow>();
    const { flow, navigator, onServer } = setUp(() => answer.promise);
    const made: number[] = [];
    flow.onServerMade(() => made.push(made.length));
    flow.open(SERVER_HOME);
    const taking = flow.take(PHOTOS);
    navigator.open(START_ROUTE);

    answer.resolve({ ...(onServer[0] as StoredSlideshow), id: "on-server" }); // cast: taken above
    await taking;

    expect(made).toEqual([0]);
  });
});
