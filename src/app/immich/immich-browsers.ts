import { ImmichBrowser, type ImmichBrowserOptions } from "./immich-browser";

/** One per key (an adding's intake, a new slideshow's visit) and listing kind; its selection lives as long. */
export class ImmichBrowsers {
  readonly #options: Omit<ImmichBrowserOptions, "withVideos">;
  readonly #photosOnly = new WeakMap<object, ImmichBrowser>();
  readonly #withVideos = new WeakMap<object, ImmichBrowser>();

  constructor(options: Omit<ImmichBrowserOptions, "withVideos">) {
    this.#options = options;
  }

  for(intake: object, withVideos: boolean): ImmichBrowser {
    const browsers = withVideos ? this.#withVideos : this.#photosOnly;
    let browser = browsers.get(intake);
    if (browser === undefined) {
      browser = new ImmichBrowser({ ...this.#options, withVideos });
      browsers.set(intake, browser);
    }
    return browser;
  }
}
