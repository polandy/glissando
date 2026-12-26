import { describe, expect, it } from "vitest";
import type { KeyValueStorage } from "../storage/storage-port";
import { createMemoryStorage } from "../testing/memory-storage";
import { createWhatsNew } from "./create-whats-new";
import { newsFile } from "./testing/news-file";

// Spec: docs/dev/app/WHATSNEW_SCREEN.md
const SEEN_KEY = "glissando.whatsNewSeen";
const NEWS = newsFile([
  ["0.1.27", ["A"]],
  ["0.1.26", ["B"]],
]);

function started(
  storage: KeyValueStorage,
  version = "0.1.27",
  { text = NEWS, logged = [] as unknown[] } = {},
) {
  const build = { version, commit: "87dd486", commitDate: "2026-12-26T10:00:00.000Z" };
  return createWhatsNew(storage, build, (error) => logged.push(error), text);
}

describe("WhatsNew", () => {
  it("on first use shows nothing and stores the running version", () => {
    const storage = createMemoryStorage();

    expect(started(storage).unseen).toBe(false);
    expect(storage.getItem(SEEN_KEY)).toBe("0.1.27");
  });

  it("after an update keeps the seen version until the news are marked as seen", () => {
    const storage = createMemoryStorage({ [SEEN_KEY]: "0.1.26" });
    const whatsNew = started(storage);

    expect(whatsNew.unseen).toBe(true);
    expect(storage.getItem(SEEN_KEY)).toBe("0.1.26");

    whatsNew.markSeen();

    expect(whatsNew.unseen).toBe(false);
    expect(storage.getItem(SEEN_KEY)).toBe("0.1.27");
    expect(started(storage).unseen).toBe(false);
  });

  it("keeps the notice's words after the news were marked as seen, for the list still open", () => {
    const whatsNew = started(createMemoryStorage({ [SEEN_KEY]: "0.1.26" }));

    whatsNew.markSeen();

    expect(whatsNew.notice("en")?.recent[0]?.points[0]?.what).toBe("A en.");
  });

  it("after a rollback shows nothing, and nothing twice after the update again", () => {
    const storage = createMemoryStorage({ [SEEN_KEY]: "0.1.27" });

    const rolledBack = started(storage, "0.1.26");
    rolledBack.markSeen();
    expect(rolledBack.unseen).toBe(false);
    expect(storage.getItem(SEEN_KEY)).toBe("0.1.27");
    expect(started(storage, "0.1.27").unseen).toBe(false);
  });

  it("never lowers the seen version another tab with a newer version stored meanwhile", () => {
    const storage = createMemoryStorage({ [SEEN_KEY]: "0.1.25" });
    const olderTab = started(storage, "0.1.26");
    storage.setItem(SEEN_KEY, "0.1.27");

    olderTab.markSeen();

    expect(olderTab.unseen).toBe(false);
    expect(storage.getItem(SEEN_KEY)).toBe("0.1.27");
  });

  it("shows nothing where the storage cannot be written, as it would return on every start", () => {
    const logged: unknown[] = [];
    const full = new Error("quota");
    const readOnly: KeyValueStorage = {
      getItem: () => "0.1.26",
      setItem: () => {
        throw full;
      },
    };

    expect(started(readOnly, "0.1.27", { logged }).unseen).toBe(false);
    expect(logged).toEqual([full]);
  });

  it("starts, and logs it, when the first version cannot be stored", () => {
    const logged: unknown[] = [];
    const full = new Error("quota");
    const readOnly: KeyValueStorage = {
      getItem: () => null,
      setItem: () => {
        throw full;
      },
    };

    expect(started(readOnly, "0.1.27", { logged }).unseen).toBe(false);
    expect(logged).toEqual([full]);
  });

  it("closes, and logs it, when the storage fills up while the notice shows", () => {
    const logged: unknown[] = [];
    const full = new Error("quota");
    let writable = true;
    const storage: KeyValueStorage = {
      getItem: () => "0.1.26",
      setItem: () => {
        if (!writable) throw full;
      },
    };
    const whatsNew = started(storage, "0.1.27", { logged });
    writable = false;

    whatsNew.markSeen();

    expect(whatsNew.unseen).toBe(false);
    expect(logged).toEqual([full]);
  });

  it("shows nothing for a file it cannot read, says why in the log and keeps the seen version", () => {
    const logged: unknown[] = [];
    const storage = createMemoryStorage({ [SEEN_KEY]: "0.1.26" });

    const whatsNew = started(storage, "0.1.27", { text: "no release text", logged });

    expect(whatsNew.unseen).toBe(false);
    expect(whatsNew.published("en")).toEqual([]);
    expect(storage.getItem(SEEN_KEY)).toBe("0.1.26");
    expect(String(logged[0])).toContain("whatsnew.md");
  });

  it("lets the notice be announced once per start", () => {
    const whatsNew = started(createMemoryStorage({ [SEEN_KEY]: "0.1.26" }));

    expect([whatsNew.takeAnnouncement(), whatsNew.takeAnnouncement()]).toEqual([true, false]);
  });

  it("reads the release text the app ships with", () => {
    const logged: unknown[] = [];
    const build = { version: "0.1.25", commit: "87dd486", commitDate: "2026-12-26T10:00:00.000Z" };

    createWhatsNew(createMemoryStorage(), build, (error) => logged.push(error));

    expect(logged).toEqual([]);
  });
});
