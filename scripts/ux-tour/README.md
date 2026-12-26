# UX screenshot tour

Walks the built app and takes a screenshot of every screen that needs neither a Glissando server
nor Immich, with generated pictures and a generated WAV. A capture aid for UX reviews and the
[design checklist](../../docs/dev/design-concept.md), not part of `npm run verify`. It needs the network for the sample songs the app fetches.

```
npm run build && npx vite preview --host 127.0.0.1 --port 4173 --strictPort &
node scripts/ux-tour/tour.mjs
```

- **Widths**: 320 × 640, 390 × 844, 820 × 1180 (touch) and 1280 × 800; 412 × 915 is walked for
  the sideways-scroll check only.
- **Themes**: light and dark, through the browser's colour scheme; the app follows the device.
- **Narrowing**: `--width <px>`, `--theme light|dark`, and `--only <flow>` (`start`, `slideshow`,
  `editors`, `player`), which creates the tour's slideshow unrecorded and then runs that flow.
- **Names**: `<flow>-<step>-<width>-<theme>.png` in `scripts/ux-tour/shots/` (ignored by git) or
  in `$UX_TOUR_OUT`.
- **Failures**: a step that cannot find its control, or a screen that scrolls sideways at 320 or
  412 px, is listed at the end with its flow, name, width and theme, and the exit code is 1. The
  other steps still run.

`tour.mjs` runs the `flow-*.mjs` screen groups for each width and theme; `matrix.mjs` holds the
sizes and arguments, `record.mjs` the screenshots and the failure list, `kit.mjs` the shared
moves. `exif.mjs` is a bundled copy of `src/import/testing/synthetic-jpeg.ts`; rebuild it if that
file changes.

## The screens behind a Glissando server

`scripts/ux-tour/server-tour.sh` covers what needs a Glissando server: the server shelf of the
library, a server slideshow's screen with the "On TV" button, the Share sheet, the link sheet
(making, error, on, expiry), the TV sheet (code, wrong code, connected), the in-app remote
(showing, paused, lost) and the Immich browser (days, selection, albums). It is a Playwright
project, `tour`, in Chromium over the e2e fakes (`e2e/support/fake-*.ts`), so it needs no
server and no Immich; its cases are `e2e/tour/*.tour.ts`.

```
scripts/ux-tour/server-tour.sh
```

- **The project** exists only while `GLISSANDO_UX_TOUR=1`, which the script sets and passes
  `--project tour`; `scripts/e2e.sh` and CI never run it. Further arguments go to
  `playwright test`.
- **Matrix, names, output and the sideways-scroll check** are those of the tour above; the
  widths are set on one page per case, so no shot is touch and all have a scale factor of 1.
- **Failures**: a screen that cannot be reached fails its case, naming the control it waited for.
