# Depth and motion

Part of the [design concept](../design-concept.md); the other tokens are in [Tokens](TOKENS.md).
Every token here is in `src/styles/tokens.css`; `src/styles/scale-tokens.test.ts` checks the
values and that no transition or animation is timed by a raw number.

## Elevation

Hairlines, not shadows: a surface is told from the ground by its colour and a 1 px
`--gl-line` border. `--gl-shadow` is only for what floats over content and can cover it: menu,
toast, drag ghost, the selected chip of a segmented control, the side-panel sheet. A sheet and
a dialog are lifted by `--gl-backdrop` behind them.

## Layers

One ordered scale; a component never invents a number.

| Token                  | Value | Use                                      |
| ---------------------- | ----- | ---------------------------------------- |
| (local)                | 1–4   | Marks inside one isolated component      |
| `--gl-layer-bar`       | 5     | Sticky header and bottom bars            |
| `--gl-layer-selection` | 10    | The selection bar, the picture viewer    |
| `--gl-layer-toast`     | 20    | The toast                                |
| `--gl-layer-blocking`  | 30    | The blocking overlay                     |
| `--gl-layer-player`    | 40    | The player and the running picture frame |
| `--gl-layer-drag`      | 50    | The drag ghost                           |

Sheets, dialogs and menus live in the browser's top layer (`<dialog>`, `popover`) and take no
z-index. A component with local marks sets `isolation: isolate`.

## Motion

| Token                    | Value    | Use                                                 |
| ------------------------ | -------- | --------------------------------------------------- |
| `--gl-motion-fast`       | 120 ms   | Hover and press feedback, a mark on a tile          |
| `--gl-motion-base`       | 200 ms   | A layer or bar entering or leaving, switch, fold    |
| `--gl-motion-slow`       | 300 ms   | A progress bar's fill, tiles gliding to a new place |
| `--gl-ease`              | ease-out | Everything that enters or moves                     |
| `--gl-loop-spin`         | 1 s      | The spinner ring, linear                            |
| `--gl-loop-shimmer`      | 1.4 s    | A skeleton's shimmer, linear                        |
| `--gl-loop-pulse`        | 1.6 s    | A pulsing "working" mark, ease-in-out               |
| `--gl-loop-sweep`        | 1.2 s    | A bar sweeping back and forth while work runs       |
| `--gl-loop-spin-reduced` | 3 s      | The spinner under reduced motion                    |

- Motion explains a change (where a layer came from, where a tile went); it never decorates.
  The start animation and the player's own transitions are content and keep their own timing.
- A tint that marks the part a tap led to fades over five times `--gl-motion-slow`; under
  reduced motion it stands for that time and goes at once.
- Keyframes that more than one component uses (`gl-spin`, `gl-shimmer`, `gl-pulse`, `gl-fade`, `gl-sweep`)
  are defined once in `base.css`.
- Under `prefers-reduced-motion: reduce`: movement becomes a fade of the same duration or
  nothing, the shimmer and pulse stand still, the spinner turns once in 3 s (it is the only
  sign of life next to its label). Every animating component has that form.
