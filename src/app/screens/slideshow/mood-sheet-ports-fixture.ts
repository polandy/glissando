import { NO_SONG_BEATS } from "../../../compose/playlist";
import type { StoredSlideshow } from "../../../library/stored-slideshow";
import { createTranslator } from "../../i18n/translator";
import { slideshowDetails } from "../../library-views/library-views";
import { moodPreviewPortsFixture } from "./mood-preview-ports-fixture";
import type { MoodSheetPorts } from "./mood-sheet-ports";

/** The Mood sheet's ports for `stored`; of its edits only the slider's is taken, by `onSeconds`. */
export function moodSheetPortsOf(
  stored: StoredSlideshow,
  onSeconds: (seconds: number) => void = () => {},
): MoodSheetPorts {
  return {
    slideshow: slideshowDetails(stored, () => "", createTranslator("de").language),
    previewPorts: moodPreviewPortsFixture(stored),
    beats: NO_SONG_BEATS,
    commands: {
      onMood: () => {},
      onResetMood: () => {},
      onEnergyPacing: () => {},
      onMoodTransition: () => {},
      onMoodMotion: () => {},
      onResetMoodStyle: () => {},
      onMoodSeconds: onSeconds,
      onMoodPictureLength: () => {},
      onMoodRepeatMusic: () => {},
    },
  };
}
