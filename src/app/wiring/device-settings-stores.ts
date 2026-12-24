import { createStorageChosenSongMarks } from "../sample-music/chosen-song-marks";
import type { KeyValueStorage } from "../storage/storage-port";
import { createStorageMusicEditorDetailsStore } from "../music-editor/music-editor-details";
import { createStorageFineSettingsFoldStore } from "../screens/slideshow/fine-settings-fold";

/** What is remembered per device, outside any slideshow: folds, switches and marks. */
export function createDeviceSettingsStores(
  storage: KeyValueStorage,
  log: (error: unknown) => void,
) {
  return {
    chosenSongMarks: createStorageChosenSongMarks(storage, log),
    fineSettingsFold: createStorageFineSettingsFoldStore(storage),
    musicEditorDetails: createStorageMusicEditorDetailsStore(storage),
  };
}
