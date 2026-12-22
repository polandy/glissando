import DecodeWorker from "../player/browser/picture-decode-worker.ts?worker&inline";

/** Its own module so a bundle that starts the worker from a file never includes the inline one. */
export function startInlineDecodeWorker(): Worker {
  return new DecodeWorker();
}
