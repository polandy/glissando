# ADR-0068: A seek that never ends is waited for only so long

**Status:** accepted

## Context

WebKit on GStreamer can deadlock the page when an `<audio>` element is torn down (its source
removed, or its frame) while the pipeline is starting its streams: a streaming thread waits in
WebKit's bus handler for the main thread, and the main thread, changing the pipeline's state,
waits for that thread's stream lock. This happens while a song first loads, and again while an
ended song that is played once more reloads. During the reload `readyState` stays up; only
`seeking` shows it, so `releaseAudio` (`src/player/browser/release-audio.ts`) waits for
`seeked`.

Under load, a seek on a paused song can stay unfinished for good: `seeking` stays `true`, no
`seeked` or `error` follows, and a later `play()` does not finish it.

| Option                                | What happens                       | Cost                                                             |
| ------------------------------------- | ---------------------------------- | ---------------------------------------------------------------- |
| Wait for `seeked` only                | never a teardown during a reload   | such a song keeps its source and pipeline as long as the page    |
| Release at once, as for a loaded song | nothing is kept                    | tears down during a reload, which deadlocks                      |
| **Wait, but give up** (chosen)        | released after `SEEK_ABANDONED_MS` | a reload slower than that would be torn down, and could deadlock |

## Decision

A seek on a loaded song is waited for `SEEK_ABANDONED_MS` (10 s), then the source is removed. A
song without metadata is still loading and has no deadline: it ends in `loadedmetadata` or
`error`.

## Consequences

- A disposed player can keep a song's source for up to 10 s.
- The wait covers the teardown only. The deadlock of a flushing seek without any teardown is
  avoided by not routing music through Web Audio on WebKit for Linux
  ([ADR-0009](0009-music-trim-and-fade.md)).
- The exported-page browser test waits the same way before it removes the page's frame.
