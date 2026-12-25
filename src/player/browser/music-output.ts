/** The parts of an element the fallback needs. */
export interface VolumeElement {
  volume: number;
}

export interface AudioNodeLike {
  connect(destination: AudioNodeLike): unknown;
  disconnect(): void;
}

export interface GainNodeLike extends AudioNodeLike {
  readonly gain: { setValueAtTime(value: number, startTime: number): unknown };
}

export interface AudioBufferSourceNodeLike extends AudioNodeLike {
  buffer: AudioBuffer | null;
  start(when?: number, offset?: number, duration?: number): void;
  stop(when?: number): void;
}

/** The parts of an `AudioContext` the music output uses. */
export interface MusicAudioContext<Element extends VolumeElement = HTMLMediaElement> {
  readonly currentTime: number;
  readonly state: string;
  readonly destination: AudioNodeLike;
  resume(): Promise<void>;
  createMediaElementSource(element: Element): AudioNodeLike;
  createGain(): GainNodeLike;
  createBufferSource(): AudioBufferSourceNodeLike;
}

/** What a video clip's sound needs from the music's Web Audio context, nothing about elements. */
export interface ClipSoundContext {
  readonly currentTime: number;
  createBufferSource(): AudioBufferSourceNodeLike;
  createGain(): GainNodeLike;
}

/** Where a clip's sound connects to; its context schedules it (`ClipSoundTrack`). */
export interface ClipSoundOutput {
  readonly context: ClipSoundContext;
  readonly destination: AudioNodeLike;
}

/** Makes the context; null or a throw where the browser has no Web Audio. */
export type CreateMusicAudioContext<Element extends VolumeElement> =
  () => MusicAudioContext<Element> | null;

/** The volume of one routed element, from 0 (silent) to 1 (as recorded). */
export interface MusicVolume {
  set(volume: number): void;
  /** Disconnects the element's nodes; the element itself stays the owner's. */
  dispose(): void;
}

/** What tells the browser engine apart. */
export type BrowserIdentity = Pick<Navigator, "vendor" | "platform">;

const RUNNING = "running";
const FULL_VOLUME = 1;
const WEBKIT_VENDOR = "Apple Computer, Inc.";
const LINUX_PLATFORM = "Linux";

/** WebKit on GStreamer can deadlock on a seek of a routed element (ADR-0009). */
function canHangOnRoutedElement({ vendor, platform }: BrowserIdentity): boolean {
  return vendor === WEBKIT_VENDOR && platform.startsWith(LINUX_PLATFORM);
}

/** Routes volume through Web Audio because iOS ignores a media element's `volume` (ADR-0009). */
export class MusicOutput<Element extends VolumeElement = HTMLMediaElement> {
  readonly #createContext: CreateMusicAudioContext<Element>;
  readonly #log: (error: unknown) => void;
  readonly #routesElements: boolean;
  /** Undefined until first needed; null once Web Audio turned out unavailable. */
  #context: MusicAudioContext<Element> | null | undefined;

  constructor(
    createContext: CreateMusicAudioContext<Element>,
    log: (error: unknown) => void = warnInConsole,
    browser: BrowserIdentity = navigator,
  ) {
    this.#createContext = createContext;
    this.#log = log;
    this.#routesElements = !canHangOnRoutedElement(browser);
  }

  /** iOS allows this only synchronously within a user gesture, so call it before any await. */
  unlock(): void {
    const context = this.#ensureContext();
    if (context !== null && context.state !== RUNNING) {
      // A refused resume leaves the context suspended; the next gesture tries again.
      context.resume().catch(this.#log);
    }
  }

  /** Routes `element` to the speakers; an element can be routed once. */
  route(element: Element): MusicVolume {
    const context = this.#routesElements ? this.#ensureContext() : null;
    if (context === null) {
      return elementVolume(element);
    }
    const source = context.createMediaElementSource(element);
    const gainNode = context.createGain();
    source.connect(gainNode);
    gainNode.connect(context.destination);
    return {
      set: (volume) => gainNode.gain.setValueAtTime(volume, context.currentTime),
      dispose: () => {
        source.disconnect();
        gainNode.disconnect();
      },
    };
  }

  /** Shares the music's master gain, so a mute silences clips too; null without Web Audio. */
  clipSoundOutput(): ClipSoundOutput | null {
    const context = this.#ensureContext();
    return context === null ? null : { context, destination: context.destination };
  }

  #ensureContext(): MusicAudioContext<Element> | null {
    if (this.#context === undefined) {
      this.#context = createOrNull(this.#createContext, this.#log);
    }
    return this.#context;
  }
}

const warnInConsole = (error: unknown): void => console.warn(error);

function createOrNull<Element extends VolumeElement>(
  createContext: CreateMusicAudioContext<Element>,
  log: (error: unknown) => void,
): MusicAudioContext<Element> | null {
  try {
    return createContext();
  } catch (error) {
    log(error);
    // Explicitly the element-volume fallback: the music still plays, only fades are lost on iOS.
    return null;
  }
}

function elementVolume(element: VolumeElement): MusicVolume {
  return {
    set: (volume) => {
      // A levelled gain may exceed 1, which an element refuses.
      element.volume = Math.min(volume, FULL_VOLUME);
    },
    dispose: () => undefined,
  };
}
