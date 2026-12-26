/** The workers this page started that have not spoken yet, so their module may still load. */
const loading = new Map<Worker, Promise<undefined>>();

export function loadingWorkerCount(): number {
  return loading.size;
}

/** Resolves once every worker of this page has sent a message, failed or been terminated. */
export async function workersLoaded(): Promise<void> {
  while (loading.size > 0) await Promise.all(loading.values());
}

/** Makes `Worker` note each worker it starts until that worker has loaded. */
export function trackLoadingWorkers(): void {
  globalThis.Worker = class extends globalThis.Worker {
    readonly #settle: () => void;

    constructor(url: string | URL, options?: WorkerOptions) {
      super(url, options);
      const { promise, resolve } = Promise.withResolvers<undefined>();
      this.#settle = () => {
        loading.delete(this);
        resolve(undefined);
      };
      loading.set(this, promise);
      this.addEventListener("message", this.#settle, { once: true });
      this.addEventListener("error", this.#settle, { once: true });
    }

    override terminate(): void {
      this.#settle();
      super.terminate();
    }
  };
}
