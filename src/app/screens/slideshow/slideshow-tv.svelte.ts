import type { TvSession } from "../../tv-remote/tv-session";

/** The slideshow screen's TV controls: whether it runs on a TV, and who opened the sheet. */
export class SlideshowTv {
  /** The code of the TV showing this slideshow. */
  runningCode = $state<string | null>(null);
  /** The sheet was opened from the Share sheet, so closing it gives the focus back there. */
  openedFromShare = false;
  readonly session: TvSession | null;

  constructor(session: TvSession | null) {
    this.session = session;
  }

  /** Follows the held remote; returns the unsubscribe function. */
  watch(): () => void {
    return this.session?.subscribeRunning((code) => (this.runningCode = code)) ?? (() => {});
  }

  open(fromShare: boolean): void {
    this.openedFromShare = fromShare;
    this.session?.open();
  }
}
