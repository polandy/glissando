import type { SlideshowEditor } from "../editing/slideshow-editor";
import type { SlideshowEditCommands } from "../screens/slideshow/slideshow-edit-commands";
import { must } from "./must";

/** Calls whichever editor `current` returns, so the actions work once the editor loads. */
export function slideshowRouteEditorActions(
  current: () => SlideshowEditor | null,
): SlideshowEditCommands {
  return {
    onTransition: (transition) => current()?.setSlideshowTransition(transition),
    onResetTransition: () => current()?.resetSlideshowTransition(),
    onLook: (look) => current()?.look.set(look),
    onResetLook: () => current()?.look.reset(),
    onMood: (mood) => current()?.mood.set(mood),
    onResetMood: () => current()?.mood.reset(),
    onMoodTransition: (transition) => current()?.mood.setTransition(transition),
    onMoodMotion: (motion) => current()?.mood.setMotion(motion),
    onResetMoodStyle: () => current()?.mood.resetStyle(),
    onMoodSeconds: (seconds) => current()?.mood.setSeconds(seconds),
    onMoodPictureLength: (length) => current()?.mood.setPictureLength(length),
    onMoodRepeatMusic: () => current()?.repeatMusicToTheEnd(),
    onEnergyPacing: (on) => current()?.setEnergyPacing(on),
    onPortraitPictures: (choice) => current()?.setPortraitPictures(choice),
    onResetPortraitPictures: () => current()?.resetPortraitPictures(),
    onDraftOpeningCard: () => must(current(), "the editor").draftOpeningCard(),
    onOpeningCard: (card) => current()?.setOpeningCard(card),
    onRemoveOpeningCard: () => current()?.removeOpeningCard(),
    onDraftClosingCard: () => must(current(), "the editor").draftClosingCard(),
    onClosingCard: (card) => current()?.setClosingCard(card),
    onRemoveClosingCard: () => current()?.removeClosingCard(),
  };
}
