# Mood

One mood per slideshow — Calm, Lively or Custom — that sets the default transition, the picture
times and the Ken Burns strength from the music's tempo (ADR-0045). A new slideshow starts on
Calm (ADR-0050, `buildStoredSlideshow`). Mockup, option A:
`https://polandy.github.io/glissando-assets/mockups/slideshow-moods/`.
The sheet also holds the switch "Follow the music's energy" ([ENERGY_PACING](ENERGY_PACING.md)).

## Moods

`MOOD_PROFILES` in `src/compose/mood-settings.ts`; Custom is no entry (the field is absent).

| Mood   | Target seconds | Beat step  | Default transition | Transition share, cap | Ken Burns strength |
| ------ | -------------- | ---------- | ------------------ | --------------------- | ------------------ |
| Calm   | 7              | 4 (phrase) | crossfade          | 45 %, 1600 ms         | 0.5 (Gentle)       |
| Lively | 3              | 2          | alternate          | 15 %, 500 ms          | 1.4 (Strong)       |

- **Picture seconds** (`moodSettings(mood, beatsPerMinute)`): with a tempo, `step = beatStep ×
60 / bpm` seconds and `seconds = max(1, round(target / step)) × step`, clamped to
  `MIN_SECONDS_PER_PICTURE`…`MAX_SECONDS_PER_PICTURE`; without one, the target seconds. Calm at
  76 BPM: 2 phrases, 6.3 s; at 128 BPM: 4 phrases, 7.5 s. Lively at 128 BPM: 3 steps, 2.8 s.
- **Tempo** (`moodTempo`): `beatsPerMinute` of the first song in play order whose beats are
  `kind: "beats"` and whose `pictureChanges` is not `"even"`; else none.
- **Ken Burns strength** `s` scales the automatic motion (`autoKenBurns`): the largest zoom is
  `1 + (MAX_ZOOM − 1) · s`, still lowered to fit the subject group (ADR-0029) and never below
  `SMALLEST_ZOOM_TRAVEL`; the pan swing is `PAN_OFFSET · s`; the scenery sweep's zooms are
  `1 + (z − 1) · s`. Custom plays the slideshow's own `motion`, `s = 1` when absent
  ([KEN_BURNS](../../composition/KEN_BURNS.md)). A picture-frame round is not a stored slideshow and keeps `s = 1`.
- **Transition length** under a mood: `share × slide duration`, capped, instead of 30 % and
  1000 ms; the beat-aligned handover (`beatTransitionDurationMs`) then works on that length.

## Composing

`composeSlideshow` with `stored.mood` set: `secondsPerPicture` is the mood's seconds
(`stored.pictureLength` ignored), the default transition is the mood's, and the transition
length and Ken Burns strength follow the table. A shorter music still shrinks the mood's seconds
to fit it, like "Fill the music" and own seconds (`picturesFillMs`, ADR-0047) — the mood keeps
its pace otherwise. Chosen duration, chosen transition and chosen motion of a picture win as always
(ADR-0008); beats snap as in `docs/dev/COMPOSITION.md`.

## Editing

- **Choose**: `setSlideshowMood(slideshow, mood | undefined)`; Custom deletes the field. The
  single settings are not touched, so Custom brings them back as they were.
- **Transitions and motion in the Mood sheet** (`MoodSettingsEditor`): a chip stores the slideshow's
  `transition` or `motion` (automatic deletes `motion`). Under a mood it leaves the mood as below,
  and the Undo toast says "No mood is on. Everything else stays as with “{mood}”."; the choice in
  force stores nothing. "Back to automatic" deletes `transition` and `motion` in one edit, keeps the
  picture length and offers Undo; under a mood, or with both already automatic, it looks off and its
  title says why: "The mood sets transitions and motion" or "Transitions and motion are already
  automatic".
- **Leave by a single change** (`leaveMood`): setting the default transition, the motion, the picture
  length or the seconds per picture while a mood is set first writes `transition` = the mood's,
  `motion` = its own (Calm `"gentle"`, Lively `"strong"`), `pictureLength` = `"seconds"`,
  `secondsPerPicture` = its target seconds, deletes `mood`, then applies the change. The toast
  "No mood is on. Everything else stays as with “{mood}”." offers "Undo", which restores the slideshow as it was before the change.
- Own values of a picture never leave the mood.

## UI

- **Tile**: the info panel's "Mood" tile sits between "Music" and "Look" and opens the sheet. It
  shows the mood's name and one short phrase ([SCREENS](../SCREENS.md)).
- **Picture length row** (`PictureLengthRow.svelte`): below the tiles, never folded; "About
  {seconds} per picture" ("… on average" under energy pacing). It opens the sheet at the picture
  length, slider focused, section tinted briefly (no fade under reduced motion); closing
  refocuses the row.
- **In the music editor** the same row opens the same sheet ([MUSIC_EDITOR](../MUSIC_EDITOR.md));
  picture length is set nowhere else. `SlideshowMoodSheet.svelte` wires it for both screens.
- **Sheet** (`slideshow/MoodSheet.svelte`): modal like the Look sheet, title "Mood".
  - **Preview** (`MoodPreview.svelte`): the real player (`createPlayer`) on the slideshow's
    first four slide units composed with the shown mood, looping, silent until its "Sound"
    toggle is on — until then it plays without the music, so it opens no audio; no badge over it. Plays at once
    and re-paces once the background music analysis finds a song's beats, or once a mood is chosen.
    Left out without pictures.
  - **Tiles**: a radiogroup — Calm "Slow, soft", Lively "Quick, on the beat", Custom "Your
    settings"; three columns. A tap stores at once; arrow keys move it.
  - **Picture length** (`MoodPictureLength.svelte`, `mood-picture-length.ts`, on the stored record the sentence
    reads): under every mood,
    between the tiles and the energy switch. "Picture length" with the length in force at its
    right, "about {seconds}" ("{seconds} on average" under energy pacing), the sentence's seconds;
    a slider 2–15 s in 0.5 s steps (`components/SecondsSlider.svelte`), its thumb on the stored
    seconds while the pictures have their own (also when fitted to the music, so arrow keys keep
    stepping), else on the step nearest that length (under a mood, while filling). With music: radios "About {seconds} each" (the mood's
    seconds, else the stored ones, also while filling) and "Fill the music"; then "Whole slideshow"
    with the Play button's length; then one muted line from `pictureLengthNotice`: "Ends with the
    music.", "The music fades out at the end.", "The music repeats and fades out at the end.",
    "Shortened to {seconds} each so the pictures end with the music." or "The music ends {time}
    before the pictures."; with the last two, "Repeat the music" turns `repeatMusic` on (toast "The
    music repeats until the slideshow ends.", Undo; a later repeat choice ends it). Dragging recomposes value, sentence, whole
    length (with the beats) and line live; a release stores `secondsPerPicture` and
    `pictureLength: "seconds"` in one edit (`setOwnSecondsPerPicture`), nothing on the step it
    began on. Under a mood a release or "Fill the music" leaves it as a chip does (toast "No mood
    is on…"); "About … each" under a mood stores nothing. The line and the button keep their room,
    so nothing below moves (E2E-198).
  - **Sentence**: one paragraph saying what the viewer sees, `role="status"` so a change of mood
    is announced (`moodSentence` in `mood-text.ts`). Its parts, in order:
    - Pace, the first that applies: "Each picture stays {from} to {to}, longer where the music is
      quiet." under energy pacing with unequal lengths ([ENERGY_PACING](ENERGY_PACING.md)); "The
      pictures share the music evenly, about {seconds} each." with No mood when the pictures fill
      the music; else "Each picture stays about {seconds}." The seconds are what the composition
      gives an automatic slide: chosen picture lengths leave less of the music to share, and a mood
      squeezed by short music names the squeezed length. Where energy pacing gives one length, the
      pace names that one.
    - Style: Calm "Soft crossfades, gentle motion."; Lively "Mixed transitions, strong motion.";
      No mood "Between pictures: {transition}. Motion: {motion}.", naming the slideshow's own.
    - Beat, only with a known tempo: "Changes land on the beat of the music."

    The paragraph is as high as the longest wording this slideshow can get, so choosing another
    mood, switching the energy or dragging moves nothing below it.

  - **Note** under it, small and muted: "Pictures with a chosen picture length, transition or
    motion keep them."
  - **Footer**: "Back to Custom" (disabled-looking under Custom; toast "Mood back to Custom"
    with "Undo") and "Done". Done, Esc or a tap on the scrim closes it; focus starts on the
    checked tile and goes back to the opener.
  - **Transitions and motion** (`MoodStyleFold.svelte`): one fold below the energy switch, under
    every mood, closed when the sheet opens; it animates (not under reduced motion) and scrolls into
    view once open. Its head names the values in force, "{transition} · {motion}" (the mood's under
    a mood, else the stored ones, "Automatic" for no motion). Inside are two radiogroups of wrapping
    chips, "Transitions" (the eight of `SLIDESHOW_TRANSITIONS`) and "Motion" (Automatic, Gentle,
    Strong, None; outlined, radius `--gl-radius`, the checked one with an accent edge and hover
    fill), moved by arrow keys, at least 44 px high under a coarse pointer; under the first,
    the sentence naming pictures that keep a transition of their own; then "Back to automatic".
  - **Toasts**: while the sheet is open the app's toast moves into it (`components/toast-host.ts`). It lies over the preview's lower part, clear
    of the "Sound" button, and scrolls with it, so it covers no control; with its "Undo" it does not
    time out. Without a preview it lies over the sheet's head.

## Stored

`StoredSlideshow.mood` (`"calm" | "lively"`, `checkSlideshowMood`), validated at the edit, the
`.glissando` reader (from format 19, `MOOD_FROM_VERSION`) and the server document reader (from
version 5). `StoredSlideshow.motion` (`"gentle" | "strong" | "none"`, `checkSlideshowMotion`)
applies only while `mood` is absent; it is read from format 24 and server document version 8. The
composed player JSON carries no mood.
