/** Jumps every running CSS transition to its end: waiting for frames times out on a loaded host. */
export function finishTransitions(): void {
  document
    .getAnimations()
    .filter((animation) => "transitionProperty" in animation)
    .forEach((animation) => animation.finish());
}
