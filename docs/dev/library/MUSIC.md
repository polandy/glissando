# Music

A slideshow plays a playlist (ADR-0023): `StoredSlideshow.songs`, in play order, empty without
music. Each song is one file the browser plays natively. Its duration is read from the file's metadata; a file the
browser cannot load, or one without a finite duration (a live stream), is rejected as
unreadable. A picked file of no known format whose first 64 KiB hold only text (no control byte
but tab, line feed, form feed and carriage return; an empty file too) is rejected as unreadable
without being opened in the browser's audio element, which is not relied on to answer for it.

The music editor sets an excerpt and fades on a song (ADR-0009); the file itself is never
changed. The music editor edits the playlist's first song. `StoredMusic.trim` (`{ startMs, endMs }`, whole ms, `0 ≤ startMs`,
`endMs ≤ durationMs`, at least `MIN_MUSIC_EXCERPT_MS` = 5000 long) is the part that plays;
absent, the whole track. `fadeInMs` and `fadeOutMs` are own fades in whole ms, 0 to 10000 in
steps of 500, 0 being off (the editor offers off, 2000 and 5000); absent, automatic.
`pictureChanges` `"even"` has the pictures share the music evenly; absent, they change on the
beat when one was found (ADR-0021). `StoredSlideshow.pictureLength` `"seconds"` has the
pictures without a chosen duration last `secondsPerPicture` each with music too; absent, they
fill the music (ADR-0022). A new slideshow is created with `"seconds"` unless the user picks
"Fill the music". `setPictureLength` (deleting the field for `undefined`, validated by
`checkPictureLength`), `setSecondsPerPicture` (half seconds, 2 to 15) and
`setOwnSecondsPerPicture` (both fields in one edit, the Mood sheet's slider) are in
`src/library/slideshow-edits-timing.ts`.
`setMusicTrim` deletes the field for `undefined` or the whole track, `setMusicFadeIn`,
`setMusicFadeOut` and `setMusicPictureChanges` for `undefined`; each addresses its song by id
and throws for one the slideshow does not play (`src/library/slideshow-edits-music.ts`); all
validate (`checkMusicTrim`, `checkMusicFadeMs`, `checkPictureChanges`). The playlist's own
edits are in `src/library/slideshow-edits-songs.ts`: `addSongs` appends (refusing a song it
already has, validating each song's own fields), `removeSong`, `moveSong` (a song with its own
settings to another place), `setBetweenSongs` (`StoredSlideshow.betweenSongs` `"sequence"`
plays the songs one after another, `checkBetweenSongs`; `undefined` deletes the field, so they
crossfade) and `setRepeatMusic` (`StoredSlideshow.repeatMusic` `true` repeats the playlist from
its first song for as long as the slideshow lasts instead of the pictures fitting a shorter one;
`undefined` deletes the field, so it plays once, ADR-0047). A removed song's media goes with the
clean-up of unreferenced media.

## Reading a song's length

`probeMusic` opens the file in an `<audio>` element for its metadata. An aborted read rejects at
once; the element drops the file only once it is past loading (`releaseAudio`, ADR-0009,
[ADR-0068](../adr/0068-a-seek-that-never-ends.md)).

## Reading a picked song

The music editor takes picked or dropped files ("Choose files": `audio/*` plus every recognised
extension, `MUSIC_FILE_PICKER_ACCEPT` — iPadOS greys out files it cannot type by location
otherwise), read one at a time in the order picked by `import/music-pick.ts` (`readPickedMusic`).
The format is recognised from the file's first bytes (`src/import/music-format.ts`): MP3, AAC,
FLAC, Opus and PCM WAV are kept as they are; ALAC, AIFF, CAF, AC-3/E-AC-3, WMA, AMR and Ogg
Vorbis, which a target browser cannot decode, are converted on the device to a FLAC copy, and only
the copy is stored (ADR-0020).

**Limits** (`src/import/music-limits.ts`): a song may weigh at most `MAX_MUSIC_BYTES` (200 MiB),
what the server accepts as an upload, and play at most `MAX_MUSIC_DURATION_MS` (20 minutes). The
duration bounds the memory of the music analysis, which decodes at the device's full rate with every
channel kept (ADR-0040): about 23 MB of Float32 per stereo minute at 48 kHz, so 460 MB at worst.
20 minutes covers any normal song and a long track and refuses an hour-long mix. Exactly at a cap
is allowed. The bytes are checked on the picked file before it is recognised, converted or probed,
and again on the FLAC copy; the duration is the probed length. A sample track (SAMPLE_MUSIC.md) is
ours and is not checked. Music that did not come through this intake, from an opened .glissando
file or a server slideshow, meets the same limits before every decode (peaks, beats, loudness and
the file check, ADR-0038): a song over them is undecodable, so its beats and loudness stay
unmeasured and an opened file holding one is refused.

## Loudness levelling and song volume

ADR-0040. Every song plays levelled: brought to `MUSIC_TARGET_LOUDNESS_LUFS` = −14 LUFS, so a quiet and a
loud song sound equally loud without any setting. A song's own volume moves it from there.

- **Measured once per file, in blocks.** `MusicAnalysisPass` (`docs/dev/library/MUSIC_ANALYSIS.md`)
  measures integrated loudness per ITU-R BS.1770: K-weighted, in 400 ms gating blocks with 75 %
  overlap, plus each block's sample peak. The blocks are stored per media id beside the beats
  (derived data: never exported, measured again where missing). A 5-minute song is about 3000
  pairs of numbers.
- **The excerpt is levelled, not the file.** The loudness of what plays — the gated integral
  over the blocks inside `trim` — follows from the stored blocks without decoding again, so a
  new trim re-levels at once. `levelDb = target − excerptLoudness`.
- **Own volume.** `StoredMusic.volumeDb`: whole dB, −12 to +6; absent, levelled (0). Set by
  `setMusicVolume` (deleting the field for `undefined` or 0), validated by `checkMusicVolumeDb`.
- **Never distorts.** `gainDb = min(levelDb + volumeDb, −1 dBFS − excerptPeak)`. When the cap
  bites, the editor says so ("as loud as it gets without distortion").
- **Not measured yet** (just added, still in the pass): played unlevelled, own volume still
  applies; the editor shows "Measuring…". Once measured it applies from the next play.
- **One number for player and export.** The composer resolves `gainDb` into the slideshow
  JSON's `MusicTrack.gain` (linear). The player sets each element's gain to
  `gain × fade/crossfade envelope × video duck × remote volume`; mute stays the master gain.
  On WebKit for Linux the element's own volume takes it, capped at 1: neither levelling nor a song's
  own volume turns it up above its recorded volume there (ADR-0009).
  The video export's per-track gain node carries `gain ×` the same envelope ramps, the duck stays
  on the music bus. The HTML export plays through the player. Clip sound is not levelled; it
  keeps its own clip volume.
