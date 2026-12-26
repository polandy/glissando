<script lang="ts">
  import type { MoodSheetPorts } from "./mood-sheet-ports";
  import MoodSheet from "./MoodSheet.svelte";

  /** The Mood sheet wired to a slideshow's edits, for the slideshow's screen and the music editor. */
  let {
    ports,
    atPictureLength = false,
    onClose,
  }: {
    ports: MoodSheetPorts;
    /** Opened for the picture length: that section is shown and its slider focused. */
    atPictureLength?: boolean;
    onClose: () => void;
  } = $props();

  // One derived per value: a new `ports` object restarts the preview only when its data changed.
  const { slideshow, previewPorts, beats, commands } = $derived(ports);
</script>

<MoodSheet
  {slideshow}
  {atPictureLength}
  {previewPorts}
  moodBeats={beats}
  onMood={commands.onMood}
  onResetMood={commands.onResetMood}
  onEnergyPacing={commands.onEnergyPacing}
  onTransition={commands.onMoodTransition}
  onMotion={commands.onMoodMotion}
  onResetStyle={commands.onResetMoodStyle}
  onSeconds={commands.onMoodSeconds}
  onPictureLength={commands.onMoodPictureLength}
  onRepeatMusic={commands.onMoodRepeatMusic}
  {onClose}
/>
