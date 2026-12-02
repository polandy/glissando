/** A drag stores on release, a wheel after `WHEEL_REST_MS` at rest, a finished change at once. */
export type FramingStep = "dragging" | "wheeling" | "done";

/** One burst of wheel ticks is one stored edit, not dozens of writes per second. */
export const WHEEL_REST_MS = 400;
