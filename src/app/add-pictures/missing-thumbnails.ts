import { PictureMissingFromImmichError } from "../../server-library/server-slideshow-store";

/** A picture gone from Immich is marked missing by the slideshow screen, so it stays blank here. */
export function reportUnlessMissingFromImmich(
  onError: (error: unknown) => void,
): (error: unknown) => void {
  return (error) => {
    if (!(error instanceof PictureMissingFromImmichError)) onError(error);
  };
}
