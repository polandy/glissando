# Import wizard — Music step

Optional, the wizard's second step. Intro: "One song or several — they play one after another
and the pictures change on their beat." The step sets no pace: a new slideshow starts on the mood
Calm (ADR-0050), changed in the slideshow afterwards.

Without tabs and both on the first phone screen: the block "Glissando music"
(`library/SAMPLE_MUSIC.md`, where the build offers it), the divider "or", and the row "Your own
music" (`library/SAMPLE_MUSIC.md`, "Where it shows" — the drop zone), with "Choose files"
(`audio/*` plus every recognised extension, `MUSIC_FILE_PICKER_ACCEPT` — iPadOS greys out files it
cannot type by location otherwise; several at once; hint "One or more files · MP3, M4A, FLAC, WAV,
Ogg, AIFF, WMA …"). Picked or dropped files join `ImportChoices.songs`, a keyed list, after the
songs already in it, and are read one at a time in the order picked by `import/music-pick.ts`
(`readPickedMusic`, the music editor's too): the format is recognised from the file's first bytes
(`src/import/music-format.ts`); MP3, AAC, FLAC, Opus and PCM WAV are kept as they are; ALAC, AIFF,
CAF, AC-3/E-AC-3, WMA, AMR and Ogg Vorbis, which a target browser cannot decode, are converted on
the device to a FLAC copy, and only the copy is stored (ADR-0020).

Once a song is in, the song list, the music editor's (`SongList.svelte`, without selecting), moves
above "Glissando music" and the row "Your own music", so a new song is never under the fixed footer; on
a desktop content width (from 700 px) the Glissando music cards stand in six columns, two full rows: per song a grip, its number in its colour, the picked
name, "1:00 · WAV" (a converted one adds "Converted from Apple Lossless on this device"), "from
0:57" where it starts in the slideshow or, dimmed, "Not reached", and × removing it (cancelling its
conversion). The grip drags the song onto another row or moves it with the arrow keys while
focused (ADR-0019's pattern). A song being read is a dashed row with its name ("Converting to FLAC
· 42 %" while converting); a file that cannot be read or converted, or is copy-protected (an iTunes
`drms` track), is a coral row "This file can't be used" until its ×; a song over a limit (below) is
a coral row "This file is larger than 200 MB" or "This file is longer than 20 minutes". The songs are placed as the
slideshow will play them, each crossfading into the next (ADR-0023).

**Limits** (`src/import/music-limits.ts`): a song may weigh at most `MAX_MUSIC_BYTES` (200 MiB),
what the server accepts as an upload, and play at most `MAX_MUSIC_DURATION_MS` (20 minutes). The
duration bounds the memory of the music analysis, which decodes at the device's full rate with every
channel kept (ADR-0040): about 23 MB of Float32 per stereo minute at 48 kHz, so 460 MB at worst.
20 minutes covers any normal song and a long track and refuses an hour-long mix. Exactly at a cap
is allowed. The bytes are checked on the picked file before it is recognised, converted or probed,
and again on the FLAC copy; the duration is the probed length. A sample track (SAMPLE_MUSIC.md) is
ours and is not checked. Music that did not come through this intake, from an opened .glissando
file or a server slideshow, meets the same limits before every decode (peaks, beats, loudness and
the file check, ADR-0038): a song over them is undecodable, so its beats and loudness stay unmeasured
and an opened file holding one is refused.

## The suggested song

The first time the step opens with no song chosen, the session asks `suggestSong` (ADR-0067; code:
`import/song-suggestion.ts`, `sample-music/suggested-track.ts`) and adds its answer as a tap on that song's "+" would
(library/SAMPLE_MUSIC.md, "Adding"). "On this device" is the device's music store, "used before"
the sample songs of the slideshows stored on this device (not those on a server). A build without
sample music suggests nothing. Unlike a tapped song:

- One that cannot be fetched leaves no row and no message.
- It is suggested once per import: removing it does not bring it back. Discarding the selection
  starts over.
- Adding another song or a file while it is still on its way drops it.
- While it is the only song the music repeats ("Repeat the music", ADR-0047), until the repeat
  switch is set by hand.

**"Chosen for you"** (ADR-0067). A slideshow created with the suggestion as its only song, the
music untouched in the step (no song added, removed or moved, repeat not set), is marked. The mark
(`sample-music/chosen-song-marks.ts`) lists slideshow ids in `localStorage`
(`glissando.songChosenForYou`), so it stays on the device, outside the slideshow and every file.
It shows while the sample song is the only song: the Music tile's second line and, in place of
"Sample", the song row's badge in the music editor. The first music edit there (add, remove or move
a song, crossfade, excerpt, fades, volume, repeat, picture changes) drops it, undo included, as
does deleting the slideshow; picture times keep it.

While a song is being suggested or any sample song downloads, the primary button reads "Create
slideshow" (with no song chosen or coming, "Create without music") and is disabled. E2E-180 runs
the step with a suggestion.

## Pace and timing

Below the songs, a muted line with a clock icon names that pace: "**Mood Calm** · about 7 s per
picture, on the music's phrases. Change it in the slideshow." — without a chosen song "…about 7 s
per picture. Change it in the slideshow." The seconds are Calm's target seconds (`moodSettings`
without a tempo: the beats are found only after creation). Mockup:
`https://polandy.github.io/glissando-assets/mockups/import-pace/`.

With a song chosen, a panel holds a strip of the pictures' thumbnails over the songs as numbered
blocks in their colours, both to one scale, a song not reached dimmed; under it "12 pictures ·
1:24" and "Music 2:10".

**How the music and pictures end** (ADR-0047): automatic pictures at Calm's seconds that would
outlast a shorter playlist shrink evenly first —
down to ⅔ of their length, never below `MIN_SLIDE_DURATION_MS` (2 s) — to end with it: a mint note
"Pictures about 4.4 s each, to end with the music." If even that floor is not enough, pictures keep
their full length and a lemon note "The music ends 0:08 before the pictures" offers "Repeat the
music" (sets `StoredSlideshow.repeatMusic`: the whole playlist plays again from its first song,
crossfading, for as long as the slideshow lasts) or "Add a song" (the same file picker). Once
repeating, the note reads "The music repeats · fades out with the last picture.", with "Play once"
turning it off again. A music longer than the slideshow is unchanged: "The music fades out with the
last picture." (with a song not reached "…; the dimmed songs are not reached."); exactly as long,
"The slideshow ends with the music." No waveform is shown, as only the duration is probed.

The row "n pictures | x s per picture | m:ss total" follows the composition rules
(`src/compose/`) at Calm's seconds.

The step has no title field: the slideshow is created with the distinct automatic title
(`docs/dev/composition/ORDER_AND_TITLE.md`), and renaming happens on the slideshow screen right
afterwards. `ImportRoute` lists the library's titles and capture dates (`existing-slideshows.ts`)
before showing the step. E2E-109 imports a second July and gets its day-range title.

"Pictures" goes back; while a song is read the primary button is disabled as "Converting …";
while a song is suggested or downloads it is disabled ("The suggested song"); otherwise "Create
slideshow" (or "Create without music") stores every chosen song in the list's
order and then the slideshow record under the blocking overlay "Creating slideshow …", opens the
slideshow; no toast confirms it, the slideshow screen's Play button pulses once on arrival
(`ImportFlow.takePlayPulse`, `PlayPreview`'s `pulse`; not under reduced motion).
