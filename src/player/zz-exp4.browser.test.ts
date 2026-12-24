import { it } from "vitest";
import { silentWav } from "../import/testing/silent-wav";
import { releaseAudio } from "./browser/release-audio";

const once = (a: HTMLAudioElement, t: string) => new Promise((r) => a.addEventListener(t, r, { once: true }));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

it("restarts ended elements and releases them at once", async () => {
  const src = URL.createObjectURL(new Blob([silentWav(100)], { type: "audio/wav" }));
  for (let round = 0; round < 60; round += 1) {
    const made = Array.from({ length: 4 }, () => new Audio(src));
    await Promise.all(made.map(async (a) => {
      a.preload = "auto";
      a.muted = true;
      await once(a, "loadedmetadata");
      void a.play();
      await once(a, "ended");
    }));
    await sleep(100);
    await Promise.all(made.map(async (a, i) => {
      void a.play().catch(() => {});
      a.currentTime = 0.05;
      a.pause();
      await sleep((round * 7 + i * 13) % 60);
      releaseAudio(a);
    }));
    if (round % 25 === 0) console.log("round", round);
  }
}, 600_000);
