// Tells which script its two modules were loaded from, for `one-script-workers.browser.test.ts`.
import { IMPORTED_SCRIPT_URL } from "./imported-script-url";

export interface ScriptUrls {
  readonly entry: string;
  readonly imported: string;
}

self.postMessage({ entry: import.meta.url, imported: IMPORTED_SCRIPT_URL } satisfies ScriptUrls);
