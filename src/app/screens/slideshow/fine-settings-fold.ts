import type { KeyValueStorage } from "../../storage/storage-port";
import { createStoredChoice, type StoredChoice } from "../../settings/stored-choice";

const FINE_SETTINGS_FOLD_CHOICES = ["open", "closed"] as const;
export type FineSettingsFold = (typeof FINE_SETTINGS_FOLD_CHOICES)[number];
export type FineSettingsFoldStore = StoredChoice<FineSettingsFold>;

const FINE_SETTINGS_FOLD_KEY = "glissando.fineSettingsFold";

/** The "Fine settings" fold, remembered per device (ADR-0048); starts closed. */
export function createStorageFineSettingsFoldStore(
  storage: KeyValueStorage,
): FineSettingsFoldStore {
  return createStoredChoice(storage, FINE_SETTINGS_FOLD_KEY, FINE_SETTINGS_FOLD_CHOICES, "closed");
}
