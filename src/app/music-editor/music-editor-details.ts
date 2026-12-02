import type { KeyValueStorage } from "../storage/storage-port";
import { createStoredChoice, type StoredChoice } from "../settings/stored-choice";

const MUSIC_EDITOR_DETAILS_CHOICES = ["shown", "hidden"] as const;
export type MusicEditorDetails = (typeof MUSIC_EDITOR_DETAILS_CHOICES)[number];
export type MusicEditorDetailsStore = StoredChoice<MusicEditorDetails>;

const MUSIC_EDITOR_DETAILS_KEY = "glissando.musicEditorDetails";

/** The "Details" switch, remembered per device; starts hidden (MUSIC_EDITOR.md). */
export function createStorageMusicEditorDetailsStore(
  storage: KeyValueStorage,
): MusicEditorDetailsStore {
  return createStoredChoice(
    storage,
    MUSIC_EDITOR_DETAILS_KEY,
    MUSIC_EDITOR_DETAILS_CHOICES,
    "hidden",
  );
}
