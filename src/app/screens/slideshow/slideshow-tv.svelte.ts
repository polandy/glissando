import type { ServerSlideshowRows } from "../../server-library/server-slideshow-sessions";
import type { TvSession } from "../../tv-remote/tv-session";

/** A server slideshow's screen: whether it runs on a TV and whether the server is reachable. */
export class SlideshowTv {
  /** The code of the TV showing this slideshow. */
  runningCode = $state<string | null>(null);
  /** The sheet was opened from the Share sheet, so closing it gives the focus back there. */
  openedFromShare = false;
  serverReachable = $state(true);
  readonly session: TvSession | null;
  readonly #rows: ServerSlideshowRows | null;

  constructor(rows: ServerSlideshowRows | null) {
    this.#rows = rows;
    this.session = rows?.tv ?? null;
  }

  /** Follows the held remote and the server; returns the unsubscribe function. */
  watch(): () => void {
    const stopServer = this.#rows?.reachability.subscribe((next) => (this.serverReachable = next));
    const stopRunning = this.session?.subscribeRunning((code) => (this.runningCode = code));
    return () => {
      stopServer?.();
      stopRunning?.();
    };
  }

  open(fromShare: boolean): void {
    if (!this.serverReachable) {
      this.#rows?.sayNeedsServer();
      return;
    }
    this.openedFromShare = fromShare;
    this.session?.open();
  }
}
