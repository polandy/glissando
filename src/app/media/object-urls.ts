import { inBackground } from "../errors/background";
export interface ObjectUrlPorts {
  load(id: string): Promise<Blob>;
  create(blob: Blob): string;
  revoke(url: string): void;
  /** A load that failed; its id stays without a URL. */
  onError(error: unknown): void;
}

/** The browser's object URL functions, for `ObjectUrlPorts`. */
export const browserObjectUrls: Pick<ObjectUrlPorts, "create" | "revoke"> = {
  create: (blob) => URL.createObjectURL(blob),
  revoke: (url) => URL.revokeObjectURL(url),
};

/** Kept in step with the ids shown, so a blob is held only while on screen; a Svelte store. */
export class ObjectUrls {
  readonly #ports: ObjectUrlPorts;
  readonly #listeners = new Set<(urls: ReadonlyMap<string, string>) => void>();
  #urls = new Map<string, string>();
  readonly #wanted = new Set<string>();
  readonly #loading = new Set<Promise<void>>();
  /** The latest load per id; an id dropped and wanted again while loading starts a new one. */
  readonly #latestLoad = new Map<string, symbol>();
  #disposed = false;

  constructor(ports: ObjectUrlPorts) {
    this.#ports = ports;
  }

  get(id: string): string | undefined {
    return this.#urls.get(id);
  }

  subscribe(listener: (urls: ReadonlyMap<string, string>) => void): () => void {
    this.#listeners.add(listener);
    listener(this.#urls);
    return () => this.#listeners.delete(listener);
  }

  sync(ids: readonly string[]): void {
    this.#requireLive();
    const next = new Set(ids);
    for (const id of [...this.#wanted]) {
      if (!next.has(id)) {
        this.#wanted.delete(id);
        this.#drop(id);
      }
    }
    this.add(ids);
  }

  /** Shows these too, keeping the others. */
  add(ids: readonly string[]): void {
    this.#requireLive();
    for (const id of ids) {
      if (!this.#wanted.has(id)) {
        this.#wanted.add(id);
        this.#track(this.#load(id));
      }
    }
  }

  /** Resolves once every load started so far has arrived or failed. */
  async settled(): Promise<void> {
    while (this.#loading.size > 0) {
      await Promise.all(this.#loading);
    }
  }

  dispose(): void {
    this.#disposed = true;
    for (const id of [...this.#wanted]) {
      this.#wanted.delete(id);
      this.#drop(id);
    }
  }

  #requireLive(): void {
    if (this.#disposed) {
      throw new Error("these object URLs were disposed; create a new ObjectUrls to show media");
    }
  }

  async #load(id: string): Promise<void> {
    const load = Symbol(id);
    this.#latestLoad.set(id, load);
    let blob: Blob;
    let isLatest: boolean;
    try {
      blob = await this.#ports.load(id);
    } catch (error) {
      this.#ports.onError(error);
      return;
    } finally {
      isLatest = this.#latestLoad.get(id) === load;
      if (isLatest) {
        this.#latestLoad.delete(id);
      }
    }
    if (!isLatest || !this.#wanted.has(id)) {
      return;
    }
    this.#publish(new Map(this.#urls).set(id, this.#ports.create(blob)));
  }

  #drop(id: string): void {
    const url = this.#urls.get(id);
    if (url === undefined) {
      return;
    }
    this.#ports.revoke(url);
    const next = new Map(this.#urls);
    next.delete(id);
    this.#publish(next);
  }

  #track(loading: Promise<void>): void {
    this.#loading.add(loading);
    inBackground(loading.finally(() => this.#loading.delete(loading)));
  }

  #publish(urls: Map<string, string>): void {
    this.#urls = urls;
    for (const listener of this.#listeners) {
      listener(urls);
    }
  }
}
