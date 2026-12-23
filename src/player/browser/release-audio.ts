export const SOURCE_ATTRIBUTE = "src";

/** Takes the source off an audio element, once it is past loading: earlier can hang WebKit. */
export function releaseAudio(audio: HTMLAudioElement): void {
  const release = () => {
    audio.removeAttribute(SOURCE_ATTRIBUTE);
    audio.load();
  };
  if (audio.readyState > 0 || audio.error !== null) {
    release();
    return;
  }
  const settled = new AbortController();
  const onSettled = () => {
    settled.abort();
    release();
  };
  audio.addEventListener("loadedmetadata", onSettled, { signal: settled.signal });
  audio.addEventListener("error", onSettled, { signal: settled.signal });
}
