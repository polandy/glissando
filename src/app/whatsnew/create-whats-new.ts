import bundledText from "../../../whatsnew.md?raw";
import type { BuildInfo } from "../settings/build-info";
import type { KeyValueStorage } from "../storage/storage-port";
import { WhatsNew } from "./whats-new.svelte";
import { parseWhatsNew } from "./whatsnew-file";

/** Reads the release text shipped inside the build; a text it cannot read shows nothing. */
export function createWhatsNew(
  storage: KeyValueStorage,
  build: BuildInfo,
  log: (error: unknown) => void,
  text = bundledText,
): WhatsNew {
  const parsed = parseWhatsNew(text);
  if (!parsed.ok) {
    log(new Error(`whatsnew.md cannot be read: ${JSON.stringify(parsed.problems)}`));
  }
  return new WhatsNew({ storage, build, file: parsed.ok ? parsed.file : null, log });
}
