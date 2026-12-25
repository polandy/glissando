/** The import that ended with its tab, as the slideshow's screen tells of it. */
export interface CutOffOffer {
  /** How many pictures did not make it in. */
  readonly count: number;
  /** The user leaves the slideshow as it is. */
  readonly onLeave: () => void;
}
