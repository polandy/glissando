import { errorResponse, HTTP_STATUS } from "../library-http";

/** The TV layer's canned refusals. */
export const noSuchTv = () =>
  errorResponse(HTTP_STATUS.notFound, "noSuchTv", "no TV session has this key or secret");
export const tvFull = () =>
  errorResponse(
    HTTP_STATUS.serviceUnavailable,
    "tvFull",
    "every TV session is in use; try again once a TV has left",
  );
export const tooManyAttempts = () =>
  errorResponse(
    HTTP_STATUS.tooManyRequests,
    "tooManyAttempts",
    "too many wrong codes from this address; try again later",
  );
export const notShown = () =>
  errorResponse(HTTP_STATUS.notFound, "notShown", "the TV is showing no slideshow yet");
