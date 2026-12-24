export const SOURCE_ATTRIBUTE = "src";

/** `seeked` ends the reload of a song played again after its end. */
const SETTLING_EVENTS = ["loadedmetadata", "seeked", "error"] as const;

/** `readyState` stays up through such a reload; only `seeking` shows it. */
function isPastLoading(audio: HTMLAudioElement): boolean {
  return audio.error !== null || (audio.readyState > 0 && !audio.seeking);
}

/** Runs `then` once tearing `audio` down is safe: earlier can hang WebKit (ADR-0009). */
export function whenPastLoading(audio: HTMLAudioElement, then: () => void): void {
  if (isPastLoading(audio)) {
    then();
    return;
  }
  const settled = new AbortController();
  const check = (event: Event) => {
    if (event.type !== "error" && audio.seeking) return;
    settled.abort();
    then();
  };
  for (const event of SETTLING_EVENTS) {
    audio.addEventListener(event, check, { signal: settled.signal });
  }
}

export function releaseAudio(audio: HTMLAudioElement): void {
  whenPastLoading(audio, () => {
    audio.removeAttribute(SOURCE_ATTRIBUTE);
    audio.load();
  });
}
