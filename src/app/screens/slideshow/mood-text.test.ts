import { describe, expect, it } from "vitest";
import { NO_SONG_BEATS, type SongBeats } from "../../../compose/playlist";
import type { StoredPicture, StoredSlideshow } from "../../../library/stored-slideshow";
import { createTranslator } from "../../i18n/translator";
import { moodName, moodSentence, moodTransitionText, type MoodSentenceInput } from "./mood-text";

const en = createTranslator("en");
const de = createTranslator("de");

function pictures(count: number, overrides: Partial<StoredPicture> = {}): StoredPicture[] {
  return Array.from({ length: count }, (_unused, index) => ({
    id: `p${index}`,
    capturedAt: "2025-07-01T10:00:00Z",
    width: 400,
    height: 300,
    fileName: `p${index}.jpg`,
    colours: { veil: "#404040", accent: "#C0C0C0" },
    ...overrides,
  }));
}

function song(durationMs: number): StoredSlideshow["songs"][number] {
  return { id: "m", fileName: "m.mp3", durationMs, mimeType: "audio/mpeg" };
}

function stored(overrides: Partial<StoredSlideshow> = {}): StoredSlideshow {
  return {
    id: "s1",
    title: "July 2025",
    createdAt: "2025-07-21T00:00:00Z",
    pictures: pictures(6),
    songs: [],
    secondsPerPicture: 5,
    ...overrides,
  };
}

const sixtyBpm: SongBeats = new Map([
  ["m", { kind: "beats", beatsMs: [0, 1000, 2000], beatsPerMinute: 60 }],
]);

function input(overrides: Partial<MoodSentenceInput> = {}): MoodSentenceInput {
  return {
    stored: stored(),
    mood: undefined,
    beats: NO_SONG_BEATS,
    energyRange: null,
    ...overrides,
  };
}

const noMood = "Between pictures: Crossfade. Motion: Automatic.";

describe("moodName", () => {
  it("names Custom and every mood", () => {
    expect(moodName(en.t, undefined)).toBe("No mood");
    expect(moodName(en.t, "calm")).toBe("Calm");
    expect(moodName(en.t, "lively")).toBe("Lively");
  });
});

describe("moodTransitionText", () => {
  it("names calm's crossfade as long, lively's mix as short", () => {
    expect(moodTransitionText(en.t, "calm")).toBe("Crossfade, long");
    expect(moodTransitionText(en.t, "lively")).toBe("Mixed, short");
  });
});

describe("moodSentence pace", () => {
  it("says how long each picture stays", () => {
    expect(moodSentence(en, input())).toBe(`Each picture stays about 5 s. ${noMood}`);
  });

  it("says the pictures share the music while they fill it", () => {
    const filling = stored({ songs: [song(42_000)] });

    expect(moodSentence(en, input({ stored: filling }))).toBe(
      `The pictures share the music evenly, about 7 s each. ${noMood}`,
    );
  });

  it("shares only what chosen picture lengths leave of the music", () => {
    const [first, ...rest] = pictures(6);
    if (first === undefined) throw new Error("no picture");
    const filling = stored({
      songs: [song(42_000)],
      pictures: [{ ...first, durationMs: 12_000 }, ...rest],
    });

    expect(moodSentence(en, input({ stored: filling }))).toContain("about 6 s each.");
  });

  it("keeps the plain pace with music once a picture length is chosen", () => {
    const own = stored({ songs: [song(42_000)], pictureLength: "seconds" });

    expect(moodSentence(en, input({ stored: own }))).toBe(
      `Each picture stays about 5 s. ${noMood}`,
    );
  });

  it("says a mood's shorter length where the music squeezes it", () => {
    // Calm wants 7 s for each of 6 pictures; 36 s of music gives each 6 s.
    const squeezed = stored({ songs: [song(36_000)] });

    expect(moodSentence(en, input({ stored: squeezed, mood: "calm" }))).toContain(
      "Each picture stays about 6 s.",
    );
  });

  it("gives the range once the energy varies the lengths", () => {
    const energyRange = { minMs: 4500, maxMs: 10_000 };

    expect(moodSentence(en, input({ energyRange }))).toBe(
      `Each picture stays 4.5 s to 10 s, longer where the music is quiet. ${noMood}`,
    );
  });

  it("names the range's one length in the plain pace while its ends are equal", () => {
    const energyRange = { minMs: 6000, maxMs: 6000 };

    expect(moodSentence(en, input({ energyRange }))).toBe(
      `Each picture stays about 6 s. ${noMood}`,
    );
  });
});

describe("moodSentence style", () => {
  it("describes Calm", () => {
    expect(moodSentence(en, input({ mood: "calm" }))).toBe(
      "Each picture stays about 7 s. Soft crossfades, gentle motion.",
    );
  });

  it("describes Lively", () => {
    expect(moodSentence(en, input({ mood: "lively" }))).toBe(
      "Each picture stays about 3 s. Mixed transitions, strong motion.",
    );
  });

  it.each([
    [undefined, "Automatisch"],
    ["gentle", "Sanft"],
    ["strong", "Kräftig"],
    ["none", "Keine"],
  ] as const)("names the stored transition and motion %s without a mood", (motion, name) => {
    const own = stored({ transition: "push-left", ...(motion === undefined ? {} : { motion }) });

    expect(moodSentence(de, input({ stored: own }))).toBe(
      `Jedes Bild bleibt etwa 5 s. Zwischen den Bildern: Schieben. Bewegung: ${name}.`,
    );
  });
});

describe("moodSentence beat", () => {
  it("adds the beat sentence only when a tempo is known", () => {
    const withMusic = stored({ songs: [song(300_000)] });
    const beat = "Changes land on the beat of the music.";

    expect(moodSentence(en, input({ stored: withMusic, mood: "calm", beats: sixtyBpm }))).toBe(
      `Each picture stays about 8 s. Soft crossfades, gentle motion. ${beat}`,
    );
    expect(moodSentence(en, input({ stored: withMusic, mood: "calm" }))).toBe(
      "Each picture stays about 7 s. Soft crossfades, gentle motion.",
    );
  });
});
