/** Types only: the worker imports nothing at runtime (ADR-0005), so the type keeps both in step. */
export interface SkipWaitingMessage {
  readonly type: "SKIP_WAITING";
}
