# Music editor

- **Music editor** (`music-editor/`, route `routes/MusicEditorRoute.svelte`; mockup:
  https://polandy.github.io/glissando-assets/mockups/music-trim/ and
  https://polandy.github.io/glissando-assets/mockups/beat-sync/ and
  https://polandy.github.io/glissando-assets/mockups/beat-durations/ and
  https://polandy.github.io/glissando-assets/mockups/playlist/ and
  https://polandy.github.io/glissando-assets/mockups/music-fits/, ADR-0009, ADR-0021, ADR-0022,
  ADR-0023, ADR-0047): the playlist's songs, the row that leads to the picture length and how one song hands
  over to the next; for the selected song its excerpt, whether the pictures change on its beats,
  and its fades. Bar: back and "Library / title / Music". Desktop: two columns, the songs, the lane (and with Details
  the selected song's waveform) on the left, the settings on the right; a container up to
  720 px wide stacks them in one column (see "Simple first"). Every change is stored at once; only a removed song
  has an undo toast ("Song removed"): "Whole track" and "Back to automatic" restore the rest in
  one tap.
  - **Simple first, Details on demand** (mockup:
    https://polandy.github.io/glissando-assets/mockups/music-editor-simple/): a "Details" switch
    (`Switch.svelte`, role "switch") at the right end of the bar, off by default and remembered on
    this device for every slideshow (`music-editor-details.ts`, injected as
    `services.musicEditorDetails`); shown only while there is music. Off (the Essentials), the
    editor shows only the song list (add, remove, reorder), the playlist lane right under it
    (mockup: https://polandy.github.io/glissando-assets/mockups/ux-p7-music-editor/, variant A2),
    the Picture length row and the one-line notice below it, and "Repeat the music"; with Essentials on a 390 × 844 phone and
    two songs it fits in two screens. On adds the lane's crossfade hatching, the selected song (heading,
    waveform with its handles, volume line, beat ticks, slideshow lane, listen buttons), "Between
    songs" (with two songs or more) and the "Song N" group: Excerpt, Volume, Picture changes,
    Fade in, Fade out. Layout (`MusicEditorScreen.svelte`, `MusicEditorPanel.svelte`, CSS only:
    `display: contents` and `order`): desktop, left the songs, the lane, then (Details) the waveform,
    right the "Slideshow" group (Picture length, Repeat, Between songs) then (Details) the "Song N"
    group; phone, one column in the order songs, lane, Slideshow group, waveform and Listen, Song
    settings. Each section is its control plus at most one outcome line; the mechanics sit behind
    an ⓘ button (`InfoButton.svelte`, the native `popover`, fixed under its button, Esc or a tap
    outside closes it), named by its section ("About volume", …). Under a coarse pointer every
    control of the editor pads its hit area to 44 px (`music-editor-touch.css`; the info button
    is 44 px itself).
  - **No music yet**: for a slideshow without songs (the panel's "Add music" opens it), a dashed
    card with a music disc, "No music yet", "Add one song or several; they play one after
    another and the pictures change on their beat." and the accent button "Add a song". With
    sample music on, no connection and no sample song on the device, the text instead reads
    "Glissando's songs need a connection the first time they are used. Add your own file, or
    come back when you are online." and follows the connection without a reload; if the
    device's songs cannot be read, the usual text stays and the error is reported. Under
    it, in the main column, the **Picture length** row, without a notice.
  - **Picture length** (`components/PictureLengthRow.svelte`, the row of the slideshow's screen):
    "About {seconds} per picture · set in Mood", also under energy pacing, where the seconds are
    the average. The seconds are those the Mood sheet names
    (`pictureSeconds` in `mood-text.ts`); while a handle is dragged they follow the excerpt. A tap
    stops a playing song and opens the Mood sheet over the editor at its picture length
    ([MOOD](slideshow-editing/MOOD.md), "Picture length row"); it is the slideshow screen's sheet
    with the same edits and Undo (`SlideshowMoodSheet.svelte`). "Done", Esc or a tap on the scrim
    closes it and returns the focus to the row (E2E-040, E2E-085; the scrim in
    `music-editor-essentials.browser.test.ts`). The sheet stays open when a song on its way
    arrives meanwhile.
  - **Songs** (`SongList.svelte`): a row per stored song, once each even while the music repeats
    (ADR-0047; the playlist lane below shows the repeats) — a grip, its number on the
    song's colour (`--gl-song-1` … `-6` in turn), the file name over "3:24" (trimmed "3:24 ·
    trimmed to 2:18"), "from 0:57" where it starts in the slideshow, and × (removes it, with
    the undo toast). A badge on the length's line (`VolumeBadge.svelte`) shows the own dB once set, or
    pulses "Measuring…" until the loudness is known; a levelled song shows none. The badge's
    place is always as wide and tall as "Measuring…" and no taller than the length's line, so a
    row never re-wraps or changes height when the measured volume arrives (on a phone so narrow
    that the two do not fit side by side, the place takes a second line in every state). A suggested song still marked reads
    "Chosen for you" instead of "Sample" (IMPORT_WIZARD.md, "The suggested song"). "Sample" is a neutral badge, "Chosen for you"
    an accent one, both in ink text (design-concept/COMPONENTS.md, "Badge and pill"). A song starting
    after the slideshow's end is dimmed and reads "Not
    reached"; it stays and plays once the slideshow grows. Tapping a row selects the song; the
    first is selected on opening and when the selected one goes. The grip
    (`song-drag.ts`, ADR-0019's pattern) drags the song onto another row, which a dashed accent
    outline marks, or moves it up and down with the arrow keys while focused. The last row of the list is "+ Add a song", a dashed
    button — the screen's only one while there are songs; with sample music it opens a sheet with the two blocks, the music block unfolded (library/SAMPLE_MUSIC.md).
    Picking one file or several (`song-intake.ts`): each is read as
    [library/MUSIC.md](../library/MUSIC.md), "Reading a picked song", says (converted to FLAC where a target browser cannot play it,
    ADR-0020), its audio stored where the slideshow lives (on this device claimed until the
    playlist with it is stored; on the server uploaded), and appended in the order picked. A song
    stored or uploaded only after the screen was left is not added, and its media is released
    (on this device cleaned up as unreferenced), as for a sample track: the closed screen's editor
    must not save its older version.
    Until then it is a dashed row with its name ("Converting to FLAC · 42 %" while converting);
    a file that cannot be used stays as a coral row "This file can't be used" until its ×; one over
    its limits reads "This file is larger than 200 MB" or "This file is
    longer than 20 minutes". A file of no known format whose first 64 KiB hold only text is such a
    file at once, without being opened in the browser's audio element
    ([library/MUSIC.md](../library/MUSIC.md)).
  - **Playlist lane** (`PlaylistLane.svelte`, in the Essentials too): "Playlist, 3 songs · 2:54" with, "Crossfades hatched" (or "One after another"), then the songs as numbered blocks in their colours from
    where each starts, a crossfade hatched where two overlap (the next song's number after the
    hatching; without the Details no hatching: neighbouring blocks meet at the middle of their
    overlap, a thin line of the lane's surface between them), songs not reached faded, and a coral mark "Slideshow ends" where the slideshow
    ends first. While the music repeats (ADR-0047) the lane shows "Repeats until the slideshow
    ends" instead, and each repeated block carries a trailing "↻" on its number; the crossfade
    hatching also covers a repeat's loop boundary, between the playlist's last block and its
    first repeated one. Below on the same scale "Slideshow, 24 pictures · 2:00": a mint bar with a
    tick per picture change; and a scale "0:00 … 2:54". The lane carries no note and no button;
    how the pictures meet the music is the one line below the Picture length row (see
    `music-editor/SELECTED_SONG.md`).

| Section                                            | What it covers                                                    |
| -------------------------------------------------- | ----------------------------------------------------------------- |
| [The selected song](music-editor/SELECTED_SONG.md) | Waveform, excerpt, volume, picture length, fades, beats, handover |
