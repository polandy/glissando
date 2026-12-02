/** Runs work nobody awaits; an unexpected failure ends in the global error reporter (a toast). */
export function inBackground(work: Promise<unknown>): void {
  work.catch(raiseGlobally);
}

function raiseGlobally(error: unknown): void {
  queueMicrotask(() => {
    throw error;
  });
}
