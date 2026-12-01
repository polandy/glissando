/** A GL object could not be created, so the player falls back to the DOM renderer. */
export class WebGlSetupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WebGlSetupError";
  }
}
