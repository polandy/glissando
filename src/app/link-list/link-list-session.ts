import type { LinkList } from "../../server-library/http-link-list-client";
import { ServerLibraryNotFoundError } from "../../server-library/server-library-client";
import type { Scheduler } from "../../ui-kit/scheduler";
import { inBackground } from "../errors/background";
import type { Reachability } from "../server-library/server-reachability";
import { COPIED_FEEDBACK_MS, NO_CLIPBOARD } from "../share-link/share-link-session";
import { deviceLinks, type DeviceLink, type DeviceLinkPorts } from "./device-link";

/** A reading shorter than this shows no skeleton. */
export const SKELETON_AFTER_MS = 300;

export interface LinkListApi {
  list(): Promise<LinkList>;
  /** Turns a link off, which deletes its copy; one already off stays off. */
  unshare(copyId: string): Promise<void>;
}

export interface LinkListPorts extends DeviceLinkPorts {
  readonly api: LinkListApi;
  readonly reachability: Reachability;
  readonly scheduler: Scheduler;
  /** Null where the browser offers none, e.g. over plain http. */
  readonly clipboard: { writeText(text: string): Promise<void> } | null;
  /** Drops this browser's memory of the copy, if it has one. */
  forget(copyId: string): void;
  onError(error: unknown): void;
  log(error: unknown): void;
}

export interface LinkListState {
  /** As last read; null until the first answer. */
  readonly links: readonly DeviceLink[] | null;
  readonly skeletonShown: boolean;
  /** The last reading failed; `links` keeps what an earlier one brought. */
  readonly readFailed: boolean;
  readonly reachable: boolean;
  /** The link whose button reads "Copied". */
  readonly copiedId: string | null;
  /** The link "Turn off the link?" asks about. */
  readonly confirming: DeviceLink | null;
  readonly turningOff: boolean;
}

/** The list of links in the settings, with the server calls behind it (share_link/LINK_LIST.md). */
export class LinkListSession {
  readonly #ports: LinkListPorts;
  readonly #listeners = new Set<(state: LinkListState) => void>();
  /** Turned off here: a reading asked for earlier may still name them. */
  readonly #turnedOff = new Set<string>();
  #state: LinkListState = {
    links: null,
    skeletonShown: false,
    readFailed: false,
    reachable: true,
    copiedId: null,
    confirming: null,
    turningOff: false,
  };
  /** Counts the readings, so only the latest one's answer counts. */
  #readings = 0;
  #disposed = false;
  #stopFollowing = () => {};
  #cancelSkeleton = () => {};
  #cancelCopied = () => {};

  constructor(ports: LinkListPorts) {
    this.#ports = ports;
  }

  get state(): LinkListState {
    return this.#state;
  }

  /** "Copy link" shows only where the browser offers the clipboard. */
  get canCopy(): boolean {
    return this.#ports.clipboard !== null;
  }

  /** Called with every change; returns the unsubscribe function. */
  subscribe(listener: (state: LinkListState) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** Reads the list, and again whenever the server answers after a silence. */
  open(): Promise<void> {
    this.#stopFollowing = this.#ports.reachability.subscribe((reachable) => {
      const isBack = reachable && !this.#state.reachable;
      this.#set({ reachable });
      if (isBack) inBackground(this.read());
    });
    return this.read();
  }

  async read(): Promise<void> {
    this.#readings += 1;
    const reading = this.#readings;
    this.#cancelSkeleton();
    if (this.#state.links === null) {
      this.#cancelSkeleton = this.#ports.scheduler.after(SKELETON_AFTER_MS, () =>
        this.#set({ skeletonShown: true, readFailed: false }),
      );
    }
    const change = await this.#readLinks();
    if (reading !== this.#readings) return;
    this.#cancelSkeleton();
    this.#set({ ...change, skeletonShown: false });
  }

  async copy(link: DeviceLink): Promise<void> {
    const { clipboard, scheduler, onError } = this.#ports;
    if (clipboard === null) throw new Error(NO_CLIPBOARD);
    try {
      await clipboard.writeText(link.url);
    } catch (error) {
      onError(error);
      return;
    }
    if (this.#disposed) return;
    this.#cancelCopied();
    this.#cancelCopied = scheduler.after(COPIED_FEEDBACK_MS, () => this.#set({ copiedId: null }));
    this.#set({ copiedId: link.id });
  }

  askTurnOff(link: DeviceLink): void {
    this.#set({ confirming: link });
  }

  /** "Cancel"; a request on its way can no longer be taken back. */
  cancelTurnOff(): void {
    if (!this.#state.turningOff) this.#set({ confirming: null });
  }

  /** Turns the link asked about off; answers whether it is off now. */
  async turnOff(): Promise<boolean> {
    const link = this.#state.confirming;
    if (link === null) throw new Error("no link to turn off: ask about one first");
    this.#set({ turningOff: true });
    const isOff = await this.#unshare(link.id);
    if (isOff) {
      this.#turnedOff.add(link.id);
      this.#ports.forget(link.id);
    }
    this.#set({
      links: this.#withoutTurnedOff(this.#state.links ?? []),
      confirming: null,
      turningOff: false,
    });
    return isOff;
  }

  /** The step closed: nothing is scheduled or followed any more. */
  dispose(): void {
    this.#disposed = true;
    this.#readings += 1;
    this.#stopFollowing();
    this.#cancelSkeleton();
    this.#cancelCopied();
    this.#listeners.clear();
  }

  async #readLinks(): Promise<Partial<LinkListState>> {
    try {
      const links = deviceLinks(await this.#ports.api.list(), this.#ports);
      return { links: this.#withoutTurnedOff(links), readFailed: false };
    } catch (error) {
      this.#ports.log(error);
      return { readFailed: true };
    }
  }

  async #unshare(copyId: string): Promise<boolean> {
    try {
      await this.#ports.api.unshare(copyId);
      return true;
    } catch (error) {
      if (error instanceof ServerLibraryNotFoundError) return true;
      this.#ports.log(error);
      return false;
    }
  }

  #withoutTurnedOff(links: readonly DeviceLink[]): readonly DeviceLink[] {
    return links.filter(({ id }) => !this.#turnedOff.has(id));
  }

  #set(change: Partial<LinkListState>): void {
    this.#state = { ...this.#state, ...change };
    for (const listener of this.#listeners) listener(this.#state);
  }
}
