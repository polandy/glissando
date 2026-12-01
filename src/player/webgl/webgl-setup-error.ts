/** The player then falls back to the DOM renderer. */
export class WebGlSetupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WebGlSetupError";
  }
}
