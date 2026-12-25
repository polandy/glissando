export const SOURCE_ATTRIBUTE = "src";

/** How long a seek on a loaded song is waited for: WebKit can leave one unfinished for good. */
export const SEEK_ABANDONED_MS = 10_000;

export const FAILED_EVENT = "error";
// `seeked` ends the reload of a song played again after its end.
const SETTLING_EVENTS = ["loadedmetadata", "seeked", FAILED_EVENT] as const;

/** `readyState` stays up through such a reload; only `seeking` shows it. */
function isPastLoading(audio: HTMLAudioElement): boolean {
  return audio.error !== null || (audio.readyState > 0 && !audio.seeking);
}

/** Runs `then` once `audio` is past loading or its seek is given up on: earlier can hang WebKit. */
export function whenPastLoading(audio: HTMLAudioElement, then: () => void): void {
  if (isPastLoading(audio)) {
    then();
    return;
  }
  const settled = new AbortController();
  let deadline: ReturnType<typeof setTimeout> | undefined;
  const settle = () => {
    clearTimeout(deadline);
    settled.abort();
    then();
  };
  const awaitSeek = () => {
    if (audio.readyState > 0) deadline ??= setTimeout(settle, SEEK_ABANDONED_MS);
  };
  const check = (event: Event) => {
    if (event.type !== FAILED_EVENT && audio.seeking) awaitSeek();
    else settle();
  };
  for (const event of SETTLING_EVENTS) {
    audio.addEventListener(event, check, { signal: settled.signal });
  }
  awaitSeek();
}

export function releaseAudio(audio: HTMLAudioElement): void {
  whenPastLoading(audio, () => {
    audio.removeAttribute(SOURCE_ATTRIBUTE);
    audio.load();
  });
}
