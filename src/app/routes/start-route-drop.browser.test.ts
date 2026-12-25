import "../../styles/tokens.css";
import "../../styles/base.css";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { MemoryLibraryStore } from "../../library/testing/memory-store";
import { FakeScheduler } from "../../ui-kit/testing/fake-scheduler";
import { Toaster } from "../toast/toaster";
import { mountStart } from "./testing/start-route-harness";

const DROP_HERE = "Bilder ablegen für eine neue Diashow oder eine Glissando-Datei zum Öffnen";
const LEFT_OUT = "Die Glissando-Datei wurde ausgelassen. Lege sie einzeln ab, um sie zu öffnen.";

let destroy = () => {};
afterEach(() => {
  destroy();
  destroy = () => {};
  document.documentElement.removeAttribute("data-theme");
});

const picture = (name: string) => new File(["x"], name, { type: "image/jpeg" });
const glissando = () => new File(["x"], "Urlaub.glissando", { type: "" });
const textFile = () => new File(["x"], "notizen.txt", { type: "text/plain" });

const BUSY_IMPORTS = {
  busy: true,
  subscribe: (listener: () => void) => {
    listener();
    return () => {};
  },
  forget: () => Promise.resolve(),
};

async function mountLibrary({ importRuns = false } = {}) {
  const opened: File[] = [];
  const dropped: File[][] = [];
  const toaster = new Toaster(new FakeScheduler());
  let settle = () => {};
  /** Resolves when the library has handed a drop on. */
  const handedOn = new Promise<void>((resolve) => (settle = resolve));
  /** Resolves when a toast shows. */
  const toasted = new Promise<void>((resolve) => {
    toaster.subscribe((toast) => toast !== null && resolve());
  });
  destroy = mountStart(new MemoryLibraryStore(), {
    ...(importRuns ? { runningImports: BUSY_IMPORTS } : {}),
    overrides: {
      toaster,
      onOpenFile: (file) => {
        opened.push(file);
        settle();
      },
      onDropPictures: (files) => {
        dropped.push([...files]);
        settle();
      },
    },
  }).destroy;
  await expect
    .element(page.getByRole("heading", { name: "Bilder rein, Diashow raus." }))
    .toBeVisible();
  return { opened, dropped, toaster, handedOn, toasted };
}

/** A transfer whose items are file entries; WebKit drops some types from a constructed transfer. */
function transferOf(files: readonly File[]): DataTransfer {
  const transfer = new DataTransfer();
  transfer.items.add(picture("carrier.jpg"));
  const entries = files.map((file) => ({
    isFile: true,
    isDirectory: false,
    file: (resolve: (file: File) => void) => resolve(file),
  }));
  Object.defineProperty(transfer, "items", {
    configurable: true,
    value: entries.map((entry) => ({ webkitGetAsEntry: () => entry })),
  });
  return transfer;
}

function dispatchDrag(type: "dragover" | "drop", files: readonly File[]): void {
  const library = page.getByRole("main").element();
  library.dispatchEvent(
    new DragEvent(type, { dataTransfer: transferOf(files), bubbles: true, cancelable: true }),
  );
}

describe("dropping onto the library", () => {
  it("says on the drop overlay that pictures make a new slideshow", async () => {
    await mountLibrary();

    dispatchDrag("dragover", [picture("a.jpg")]);

    await expect.element(page.getByText(DROP_HERE)).toBeVisible();
  });

  it("keeps the drop overlay inside the screen at 320 and 412 px, light and dark", async () => {
    await mountLibrary();
    dispatchDrag("dragover", [picture("a.jpg")]);
    await expect.element(page.getByText(DROP_HERE)).toBeVisible();

    for (const [width, height] of [
      [320, 640],
      [412, 915],
    ] as const) {
      await page.viewport(width, height);
      for (const theme of ["light", "dark"]) {
        document.documentElement.setAttribute("data-theme", theme);
        const { scrollWidth, clientWidth } = document.documentElement;
        expect(scrollWidth, `${width} px, ${theme}`).toBeLessThanOrEqual(clientWidth);
        const { right } = page.getByText(DROP_HERE).element().getBoundingClientRect();
        expect(right, `${width} px, ${theme}`).toBeLessThanOrEqual(clientWidth);
      }
    }
  });

  it("keeps today's notice for a single file that is neither a picture nor a Glissando file", async () => {
    const { opened, dropped, handedOn } = await mountLibrary();
    const file = textFile();

    dispatchDrag("drop", [file]);

    await handedOn;
    expect(opened).toEqual([file]);
    expect(dropped).toEqual([]);
  });

  it("starts a new slideshow from dropped pictures", async () => {
    const { opened, dropped, handedOn } = await mountLibrary();
    const files = [picture("a.jpg"), picture("b.jpg")];

    dispatchDrag("drop", files);

    await handedOn;
    expect(dropped).toEqual([files]);
    expect(opened).toEqual([]);
  });

  it("opens a single dropped Glissando file as before", async () => {
    const { opened, dropped, handedOn } = await mountLibrary();
    const file = glissando();

    dispatchDrag("drop", [file]);

    await handedOn;
    expect(opened).toEqual([file]);
    expect(dropped).toEqual([]);
  });

  it("leaves a Glissando file out of a mixed drop and says so", async () => {
    const { opened, dropped, toaster, handedOn } = await mountLibrary();
    const pictures = [picture("a.jpg"), picture("b.jpg")];

    dispatchDrag("drop", [glissando(), ...pictures]);

    await handedOn;
    expect(dropped).toEqual([pictures]);
    expect(opened).toEqual([]);
    expect(toaster.current?.text).toBe(LEFT_OUT);
  });

  it("starts a new slideshow from a single dropped video", async () => {
    const { opened, dropped, handedOn } = await mountLibrary();
    const video = new File(["x"], "reise.mp4", { type: "video/mp4" });

    dispatchDrag("drop", [video]);

    await handedOn;
    expect(dropped).toEqual([[video]]);
    expect(opened).toEqual([]);
  });

  it("starts a new slideshow from the pictures inside a dropped folder", async () => {
    const { opened, dropped, handedOn } = await mountLibrary();
    const inside = picture("im-ordner.jpg");
    const decoy = picture("nur-files.jpg");
    const fileEntry = {
      isFile: true,
      isDirectory: false,
      file: (resolve: (file: File) => void) => resolve(inside),
    };
    const pages: unknown[][] = [[fileEntry], []];
    const folder = {
      isFile: false,
      isDirectory: true,
      createReader: () => ({
        readEntries: (resolve: (entries: unknown[]) => void) => resolve(pages.shift() ?? []),
      }),
    };
    const transfer = transferOf([decoy]);
    Object.defineProperty(transfer, "items", { value: [{ webkitGetAsEntry: () => folder }] });

    page
      .getByRole("main")
      .element()
      .dispatchEvent(new DragEvent("drop", { dataTransfer: transfer, bubbles: true }));

    await handedOn;
    expect(dropped.map((files) => files.map((file) => file.name))).toEqual([[inside.name]]);
    expect(opened).toEqual([]);
  });

  it("ignores dropped pictures while another import runs", async () => {
    const { opened, dropped, toasted } = await mountLibrary({ importRuns: true });

    // The mixed drop's toast shows that the drop was processed before the pictures are ignored.
    dispatchDrag("drop", [glissando(), picture("a.jpg")]);

    await toasted;
    expect(dropped).toEqual([]);
    expect(opened).toEqual([]);
  });

  it("leaves out several dropped Glissando files and says so", async () => {
    const { opened, dropped, toaster, toasted } = await mountLibrary();

    dispatchDrag("drop", [glissando(), glissando()]);

    await toasted;
    expect(toaster.current?.text).toBe(LEFT_OUT);
    expect(opened).toEqual([]);
    expect(dropped).toEqual([]);
  });
});
