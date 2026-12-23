import { describe, expect, it } from "vitest";
import type { RenderFrame, SlideLayer } from "./ports";
import { TimelineChangedError } from "./same-timeline";
import type { Card, KenBurns, PictureSlide, Slideshow } from "./slideshow";
import { nextEvent, setUp, slide } from "./slideshow-player-fixtures";
import type { FakePicture } from "./testing/fakes";

const SHOWN_MOTION = slide("a.jpg", 4000).kenBurns;
const NEW_MOTION: KenBurns = {
  from: { zoom: 1.5, centerX: 0.2, centerY: 0.3 },
  to: { zoom: 1, centerX: 0.5, centerY: 0.5 },
  easing: "ease-out",
};

function recomposedSlide(...args: Parameters<typeof slide>): PictureSlide {
  return { ...slide(...args), kenBurns: NEW_MOTION, caption: "At the lake" };
}

/** The slideshow of `setUp` composed again: the same timeline, every slide with new motion. */
const RECOMPOSED: Slideshow = {
  formatVersion: 9,
  title: "July 2025",
  music: [
    { src: "summer.mp3", atMs: 0, startMs: 0, endMs: 600_000, fadeInMs: 0, fadeOutMs: 0, gain: 1 },
  ],
  slides: [
    recomposedSlide("a.jpg", 4000, 1000),
    recomposedSlide("b.jpg", 5000),
    recomposedSlide("c.jpg", 3000),
  ],
};

const OTHER_TIMELINE: Slideshow = { ...RECOMPOSED, slides: RECOMPOSED.slides.slice(0, 2) };

/** Each picture a frame draws with its motion, the outgoing slide first. */
function drawnMotions(frame: RenderFrame<FakePicture> | undefined) {
  if (frame === undefined) throw new Error("no frame was drawn");
  const layers: readonly SlideLayer<FakePicture>[] =
    frame.kind === "slide" ? [frame.slide] : [frame.from, frame.to];
  return layers.map((layer) => {
    if (layer.kind === "ground") throw new Error("expected a picture layer");
    return [layer.picture.src, layer.motion.kenBurns];
  });
}

async function playing() {
  const rig = setUp();
  await rig.ready();
  rig.player.play();
  return rig;
}

describe("SlideshowPlayer.updateUpcoming", () => {
  it("draws a slide that had not begun with the new motion", async () => {
    const { player, renderer, advance } = await playing();
    advance(1000);

    player.updateUpcoming(RECOMPOSED);
    advance(4000);

    expect(drawnMotions(renderer.lastFrame)).toEqual([["b.jpg", NEW_MOTION]]);
  });

  it("keeps the motion of the slide on screen", async () => {
    const { player, renderer, advance } = await playing();
    advance(1000);

    player.updateUpcoming(RECOMPOSED);
    advance(100);
    expect(drawnMotions(renderer.lastFrame)).toEqual([["a.jpg", SHOWN_MOTION]]);

    advance(2100);
    expect(drawnMotions(renderer.lastFrame)).toEqual([
      ["a.jpg", SHOWN_MOTION],
      ["b.jpg", NEW_MOTION],
    ]);
  });

  it("keeps the motion of both slides of a running transition", async () => {
    const { player, pictures, renderer, advance } = await playing();
    advance(3500);

    player.updateUpcoming(RECOMPOSED);
    advance(100);
    expect(drawnMotions(renderer.lastFrame)).toEqual([
      ["a.jpg", SHOWN_MOTION],
      ["b.jpg", SHOWN_MOTION],
    ]);

    advance(1400);
    expect(drawnMotions(renderer.lastFrame)).toEqual([["b.jpg", SHOWN_MOTION]]);
    pictures.complete("c.jpg");
    await pictures.settled("c.jpg");
    const seeked = nextEvent(player, "seeked");
    player.currentTime = 10;
    await seeked;
    expect(drawnMotions(renderer.lastFrame)).toEqual([["c.jpg", NEW_MOTION]]);
  });

  it("keeps the motion of a slide already shown, also after a seek back to it", async () => {
    const { player, pictures, renderer, advance } = await playing();
    advance(5000);
    player.updateUpcoming(RECOMPOSED);

    const seeked = nextEvent(player, "seeked");
    player.currentTime = 1;
    pictures.complete("a.jpg");
    await seeked;

    expect(drawnMotions(renderer.lastFrame)).toEqual([["a.jpg", SHOWN_MOTION]]);
  });

  it("loads no picture again and releases none", async () => {
    const { player, pictures, renderer, advance } = await playing();
    advance(1000);

    player.updateUpcoming(RECOMPOSED);
    advance(2500);

    expect(drawnMotions(renderer.lastFrame)).toContainEqual(["b.jpg", NEW_MOTION]);
    expect(pictures.requested).toEqual(["a.jpg", "b.jpg", "c.jpg"]);
    expect(pictures.released).toEqual([]);
    expect(renderer.forgotten).toEqual([]);
  });

  it("fires no event and leaves the time where it was", async () => {
    const { player, events, music, advance } = await playing();
    advance(1000);
    let timeUpdates = 0;
    player.addEventListener("timeupdate", () => (timeUpdates += 1));
    const before = { events: [...events], music: [...music.calls] };

    player.updateUpcoming(RECOMPOSED);

    expect(player.currentTime).toBe(1);
    expect(player.paused).toBe(false);
    expect({ events, music: music.calls }).toEqual(before);
    expect(timeUpdates).toBe(0);
    advance(100);
    expect(player.currentTime).toBe(1.1);
    expect(timeUpdates).toBe(1);
  });

  it("draws nothing while paused", async () => {
    const { player, renderer, frames, ready } = setUp();
    await ready();
    const drawn = renderer.frames.length;

    player.updateUpcoming(RECOMPOSED);

    expect(renderer.frames).toHaveLength(drawn);
    expect(frames.hasPendingFrame).toBe(false);
  });

  it("keeps the look and end fade of the shown slideshow", async () => {
    const { player, pictures, renderer, ready } = setUp();
    await ready();

    player.updateUpcoming({ ...RECOMPOSED, title: "August 2025", look: "warm", endFadeMs: 3000 });
    const seeked = nextEvent(player, "seeked");
    player.currentTime = 11;
    pictures.complete("c.jpg");
    await seeked;

    expect(drawnMotions(renderer.lastFrame)).toEqual([["c.jpg", NEW_MOTION]]);
    expect(renderer.lastFrame).toMatchObject({ look: "none", endFade: 0 });
  });

  it("prepares an upcoming slide again after the swap", async () => {
    const { player, renderer, advance } = await playing();
    advance(1000);
    expect(renderer.prepared.at(-1)).toEqual({
      picture: expect.objectContaining({ src: "b.jpg" }) as FakePicture,
    });

    player.updateUpcoming(RECOMPOSED);
    advance(100);

    expect(renderer.prepared.at(-1)).toEqual({
      picture: expect.objectContaining({ src: "b.jpg" }) as FakePicture,
      caption: "At the lake",
    });
  });

  it("refuses a slideshow with another timeline and keeps playing the shown one", async () => {
    const { player, renderer, advance } = await playing();
    advance(1000);

    expect(() => player.updateUpcoming(OTHER_TIMELINE)).toThrow(TimelineChangedError);
    advance(4000);

    expect(player.paused).toBe(false);
    expect(player.currentTime).toBe(5);
    expect(drawnMotions(renderer.lastFrame)).toEqual([["b.jpg", SHOWN_MOTION]]);
  });

  it("refuses after destroy", async () => {
    const { player } = await playing();
    player.destroy();

    expect(() => player.updateUpcoming(RECOMPOSED)).toThrow(/destroyed/);
  });
});

describe("SlideshowPlayer.updateUpcoming, cards", () => {
  function card(title: string): Card {
    return { title, style: "modern", position: "centre", ink: "light", entrance: "rise" };
  }

  /** `RECOMPOSED` with a card on the slide at each given index. */
  function withCards(cards: Readonly<Record<number, Card>>): Slideshow {
    return {
      ...RECOMPOSED,
      slides: RECOMPOSED.slides.map((upcoming, index) => {
        const added = cards[index];
        return added === undefined ? upcoming : { ...upcoming, card: added };
      }),
    };
  }

  it("has the renderer forget the card of a replaced slide", async () => {
    const { player, renderer } = await playing();
    const replaced = card("Before");
    player.updateUpcoming(withCards({ 2: replaced }));

    player.updateUpcoming(withCards({ 2: card("After") }));

    expect(renderer.forgottenCards).toHaveLength(1);
    expect(renderer.forgottenCards[0]).toBe(replaced);
  });

  it("keeps a card the new slides still show", async () => {
    const { player, renderer } = await playing();
    const moved = card("Kept");
    const replaced = card("Before");
    player.updateUpcoming(withCards({ 1: replaced, 2: moved }));

    player.updateUpcoming(withCards({ 1: moved }));

    expect(renderer.forgottenCards).toHaveLength(1);
    expect(renderer.forgottenCards[0]).toBe(replaced);
  });
});
