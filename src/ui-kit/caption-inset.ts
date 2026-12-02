/** The overlaid controls' bar, in CSS pixels: its whole height and the fade above its content. */
export interface ControlsBar {
  readonly height: number;
  readonly fadeHeight: number;
}

/** Above the controls while they show, never below `safeAreaBottom` (the home indicator). */
export function captionInset(
  controlsVisible: boolean,
  bar: ControlsBar,
  safeAreaBottom: number,
): number {
  const aboveControls = controlsVisible ? bar.height - bar.fadeHeight : 0;
  return Math.max(safeAreaBottom, aboveControls, 0);
}

/** How a new caption inset reaches the player: `captionInset` glides, `jumpCaptionInset` jumps. */
export function captionInsetMotion(context: {
  readonly firstPlacement: boolean;
  readonly reducedMotion: boolean;
}): "glide" | "jump" {
  return context.firstPlacement || context.reducedMotion ? "jump" : "glide";
}
