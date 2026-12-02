import { describe, expect, it } from "vitest";
import { setUp } from "./editor-test-harness";

/** A drafted card as it is stored: an empty subtitle is not kept. */
function stored<T extends { subtitle?: string | undefined }>(card: T): Omit<T, "subtitle"> {
  const { subtitle, ...rest } = card;
  return subtitle === undefined || subtitle === "" ? rest : { ...rest, subtitle };
}

describe("SlideshowEditor's title slide and closing slide (ADR-0032, TITLE_SLIDES.md)", () => {
  it("drafts the opening card's defaults without storing them", async () => {
    const { editor, store } = await setUp(["a", "b"]);

    const card = editor.draftOpeningCard();
    await editor.settled();

    expect(card.background).toEqual({
      kind: "picture",
      pictureId: "a",
      fade: 60,
      tint: "picture",
    });
    expect((await store.getSlideshow("show")).openingCard).toBeUndefined();
  });

  it("returns the opening card already stored instead of making new defaults", async () => {
    const { editor, store } = await setUp(["a", "b"]);
    const first = editor.draftOpeningCard();
    editor.setOpeningCard(first);
    await editor.settled();

    const second = editor.draftOpeningCard();
    await editor.settled();

    expect(second).toEqual(stored(first));
    expect((await store.getSlideshow("show")).openingCard).toEqual(stored(first));
  });

  it("stores a change to the opening card at once", async () => {
    const { editor, store } = await setUp(["a", "b"]);
    const card = editor.draftOpeningCard();
    await editor.settled();

    editor.setOpeningCard({ ...card, title: "Juli am See" });
    await editor.settled();

    expect((await store.getSlideshow("show")).openingCard?.title).toBe("Juli am See");
  });

  it("drops the opening card outright when removed", async () => {
    const { editor, store } = await setUp(["a", "b"]);
    editor.setOpeningCard(editor.draftOpeningCard());
    await editor.settled();

    editor.removeOpeningCard();
    await editor.settled();

    expect((await store.getSlideshow("show")).openingCard).toBeUndefined();
  });

  it("removing the title slide offers an undo that restores it exactly", async () => {
    const { editor, toaster, store } = await setUp(["a", "b"]);
    const card = editor.draftOpeningCard();
    editor.setOpeningCard(card);
    editor.removeOpeningCard();
    await editor.settled();
    expect(toaster.current?.text).toBe("Titelbild entfernt");
    expect(toaster.current?.action?.label).toBe("Rückgängig");

    toaster.act();

    await editor.settled();
    expect((await store.getSlideshow("show")).openingCard).toEqual(stored(card));
  });

  it("a later edit of the title slide ends the removal's undo", async () => {
    const { editor, toaster, store } = await setUp(["a", "b"]);
    const created = editor.draftOpeningCard();
    editor.setOpeningCard(created);
    editor.removeOpeningCard();
    const undo = toaster.current?.action;

    editor.setOpeningCard(created);
    undo?.run();

    await editor.settled();
    expect(toaster.current).toBeNull();
    expect((await store.getSlideshow("show")).openingCard).toEqual(stored(created));
  });

  it("removing the closing slide offers an undo that restores it exactly", async () => {
    const { editor, toaster, store } = await setUp(["a", "b"]);
    const card = editor.draftClosingCard();
    editor.setClosingCard(card);
    editor.removeClosingCard();
    await editor.settled();
    expect(toaster.current?.text).toBe("Schlussbild entfernt");

    toaster.act();

    await editor.settled();
    expect((await store.getSlideshow("show")).closingCard).toEqual(stored(card));
  });

  it("drafts the closing card's defaults over the last picture without storing them", async () => {
    const { editor, store } = await setUp(["a", "b", "c"]);

    const card = editor.draftClosingCard();
    await editor.settled();

    expect(card.title).toBe("");
    expect(card.background).toEqual({
      kind: "picture",
      pictureId: "c",
      fade: 60,
      tint: "picture",
    });
    expect((await store.getSlideshow("show")).closingCard).toBeUndefined();
  });

  it("stores a change to the closing card at once", async () => {
    const { editor, store } = await setUp(["a", "b"]);
    const card = editor.draftClosingCard();
    await editor.settled();

    editor.setClosingCard({ ...card, title: "Danke fürs Zuschauen" });
    await editor.settled();

    expect((await store.getSlideshow("show")).closingCard?.title).toBe("Danke fürs Zuschauen");
  });

  it("drops the closing card outright when removed", async () => {
    const { editor, store } = await setUp(["a", "b"]);
    editor.setClosingCard(editor.draftClosingCard());
    await editor.settled();

    editor.removeClosingCard();
    await editor.settled();

    expect((await store.getSlideshow("show")).closingCard).toBeUndefined();
  });

  it("normalizes a raw title and subtitle before storing the opening card", async () => {
    const { editor, store } = await setUp(["a", "b"]);
    const card = editor.draftOpeningCard();
    await editor.settled();

    editor.setOpeningCard({ ...card, title: "Juli  am   See ", subtitle: "  Summer  trip  " });
    await editor.settled();

    const stored = await store.getSlideshow("show");
    expect(stored.openingCard?.title).toBe("Juli am See");
    expect(stored.openingCard?.subtitle).toBe("Summer trip");
  });

  it("normalizes a raw title before storing the closing card", async () => {
    const { editor, store } = await setUp(["a", "b"]);
    const card = editor.draftClosingCard();
    await editor.settled();

    editor.setClosingCard({ ...card, title: " Danke  fürs Zuschauen  " });
    await editor.settled();

    const stored = await store.getSlideshow("show");
    expect(stored.closingCard?.title).toBe("Danke fürs Zuschauen");
  });

  it("cuts a card title and subtitle longer than 80 graphemes down to 80", async () => {
    const { editor, store } = await setUp(["a", "b"]);
    const card = editor.draftOpeningCard();
    await editor.settled();

    editor.setOpeningCard({ ...card, title: "é".repeat(81), subtitle: "👍".repeat(90) });
    await editor.settled();

    const stored = await store.getSlideshow("show");
    expect(stored.openingCard?.title).toBe("é".repeat(80));
    expect(stored.openingCard?.subtitle).toBe("👍".repeat(80));
  });
});
