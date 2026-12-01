/** Its own module so bundles that start the worker differently never include the worker file. */
export function startPictureDecodeWorker(): Worker {
  return new Worker(new URL("./picture-decode-worker.ts", import.meta.url), { type: "module" });
}
