import type { Command, PlaybackState } from "../../src/tv-remote/tv-protocol";
import { newShareToken, type RandomBytes } from "../share-token";
import { createClaimLockout } from "./claim-lockout";
import { drawCode } from "./tv-code";
import { evictionCandidate, type Session } from "./tv-session";

/** TV sessions in memory only: no timer, no socket; expiry is checked on each call. */

export const SESSION_IDLE_MS = 15 * 60 * 1000;
/** A session ends this long after it was made, even with its TV and remote there. */
export const SESSION_MAX_LIFETIME_MS = 12 * 60 * 60 * 1000;
/** Each session holds one TV stream, so this caps the open TV streams too. */
export const MAX_SESSIONS = 100;
/** One origin's share of the hub; one more session of it replaces its own oldest. */
export const MAX_SESSIONS_PER_ORIGIN = 10;
/** The origin of a caller that names none, such as a test. */
export const UNKNOWN_ORIGIN = "unknown";
/** One more remote stream of a session closes its oldest. */
export const MAX_REMOTE_STREAMS = 4;

type NoData = Readonly<Record<string, never>>;
const NO_DATA: NoData = {};

export interface TvSnapshot {
  readonly claimed: boolean;
  readonly showing: boolean;
  readonly remotePresent: boolean;
}

export type TvEvent =
  | { readonly name: "snapshot"; readonly data: TvSnapshot }
  | { readonly name: "claimed" | "show" | "end"; readonly data: NoData }
  | { readonly name: "command"; readonly data: Command }
  | { readonly name: "remote"; readonly data: { readonly present: boolean } };

export type RemoteEvent =
  | {
      readonly name: "snapshot";
      readonly data: { readonly tvPresent: boolean; readonly state: PlaybackState | null };
    }
  | { readonly name: "state"; readonly data: PlaybackState }
  | { readonly name: "tv"; readonly data: { readonly present: boolean } }
  | { readonly name: "end"; readonly data: NoData };

/** One open stream: the hub sends to it, and closes it when the session ends or is replaced. */
export interface EventSink<Event> {
  send(event: Event): void;
  close(): void;
}

/** Called by the stream's owner when it closed; calling it again does nothing. */
export type CloseStream = () => void;

/** Way A: the slideshow the phone chose, if it chose one yet. Way B: the share link's token. */
export type SlideshowSource =
  | { readonly kind: "chosen"; readonly slideshowId: string | undefined }
  | { readonly kind: "link"; readonly token: string };

export interface TvHubDependencies {
  /** Milliseconds since the epoch. */
  readonly now: () => number;
  readonly randomBytes: RandomBytes;
}

export type TvHub = ReturnType<typeof createTvHub>;

export function createTvHub({ now, randomBytes }: TvHubDependencies) {
  const byTvKey = new Map<string, Session>();
  const bySecret = new Map<string, Session>();
  const byCode = new Map<string, Session>();
  const claimLockout = createClaimLockout(now);

  const newKey = (): string => {
    const key = newShareToken(randomBytes);
    if (byTvKey.has(key) || bySecret.has(key)) {
      throw new Error("the random source answered a key a live session already has");
    }
    return key;
  };

  const end = (session: Session): void => {
    byTvKey.delete(session.tvKey);
    if (session.remoteSecret !== undefined) bySecret.delete(session.remoteSecret);
    if (session.code !== undefined) byCode.delete(session.code);
    const tv = session.tv;
    session.tv = undefined;
    tv?.send({ name: "end", data: NO_DATA });
    tv?.close();
    const remotes = [...session.remotes];
    session.remotes.clear();
    for (const remote of remotes) {
      remote.send({ name: "end", data: NO_DATA });
      remote.close();
    }
  };

  const isExpired = (session: Session) =>
    now() - session.createdAt >= SESSION_MAX_LIFETIME_MS ||
    (session.tv === undefined && now() - session.tvLeftAt >= SESSION_IDLE_MS);

  const sweep = (): void => {
    for (const session of [...byTvKey.values()]) {
      if (isExpired(session)) end(session);
    }
  };

  /** Only an origin's own session is ever replaced, so one origin cannot push out another's. */
  const makeRoom = (origin: string): boolean => {
    const own = [...byTvKey.values()].filter((session) => session.origin === origin);
    if (own.length < MAX_SESSIONS_PER_ORIGIN && byTvKey.size < MAX_SESSIONS) return true;
    const candidate = evictionCandidate(own);
    if (candidate === undefined) return false;
    end(candidate);
    return true;
  };

  const add = (
    session: Omit<Session, "tvKey" | "remotes" | "createdAt" | "tvLeftAt" | "origin">,
    origin: string,
  ) => {
    sweep();
    if (!makeRoom(origin)) return undefined;
    const time = now();
    const made: Session = {
      ...session,
      origin,
      tvKey: newKey(),
      remotes: new Set(),
      createdAt: time,
      tvLeftAt: time,
    };
    byTvKey.set(made.tvKey, made);
    if (made.remoteSecret !== undefined) bySecret.set(made.remoteSecret, made);
    if (made.code !== undefined) byCode.set(made.code, made);
    return made;
  };

  const live = <Key>(map: Map<Key, Session>, key: Key): Session | undefined => {
    sweep();
    return map.get(key);
  };

  const sendToRemotes = (session: Session, event: RemoteEvent) => {
    for (const remote of session.remotes) remote.send(event);
  };

  return {
    /** Way A: a session waiting for the phone to claim its code; none while the hub is full. */
    create(origin: string = UNKNOWN_ORIGIN): { tvKey: string; code: string } | undefined {
      const session = add(
        {
          remoteSecret: undefined,
          code: drawCode(randomBytes, (code) => byCode.has(code)),
          source: { kind: "chosen", slideshowId: undefined },
          tv: undefined,
          state: undefined,
        },
        origin,
      );
      if (session === undefined) return undefined;
      return { tvKey: session.tvKey, code: session.code ?? "" };
    },

    /** Way B: a session bound to the share link `token` for its whole life; none while full. */
    createBound(
      token: string,
      origin: string = UNKNOWN_ORIGIN,
    ): { tvKey: string; remoteSecret: string } | undefined {
      const remoteSecret = newKey();
      const session = add(
        {
          remoteSecret,
          code: undefined,
          source: { kind: "link", token },
          tv: undefined,
          state: undefined,
        },
        origin,
      );
      if (session === undefined) return undefined;
      return { tvKey: session.tvKey, remoteSecret };
    },

    /** The remote's secret for `code`, once; afterwards the code is gone. */
    claim(code: string, origin: string = UNKNOWN_ORIGIN): string | undefined {
      if (claimLockout.isLocked(origin)) return undefined;
      const session = live(byCode, code);
      if (session === undefined) {
        claimLockout.recordWrongClaim(origin);
        return undefined;
      }
      byCode.delete(code);
      session.code = undefined;
      const remoteSecret = newKey();
      session.remoteSecret = remoteSecret;
      bySecret.set(remoteSecret, session);
      session.tv?.send({ name: "claimed", data: NO_DATA });
      return remoteSecret;
    },

    /** Whether `origin` guessed wrong codes too often to try another for a while. */
    claimLocked: (origin: string): boolean => claimLockout.isLocked(origin),

    show(remoteSecret: string, slideshowId: string): "shown" | "noSuchTv" | "boundToLink" {
      const session = live(bySecret, remoteSecret);
      if (session === undefined) return "noSuchTv";
      if (session.source.kind === "link") return "boundToLink";
      session.source = { kind: "chosen", slideshowId };
      session.tv?.send({ name: "show", data: NO_DATA });
      return "shown";
    },

    sourceOf(tvKey: string): SlideshowSource | undefined {
      return live(byTvKey, tvKey)?.source;
    },

    hasRemoteSecret: (remoteSecret: string): boolean => live(bySecret, remoteSecret) !== undefined,

    /** Replays a `snapshot` first; a second stream of the TV closes the first. */
    connectTv(tvKey: string, sink: EventSink<TvEvent>): CloseStream | undefined {
      const session = live(byTvKey, tvKey);
      if (session === undefined) return undefined;
      const previous = session.tv;
      session.tv = sink;
      if (previous === undefined) {
        sendToRemotes(session, { name: "tv", data: { present: true } });
      } else {
        previous.close();
      }
      sink.send({
        name: "snapshot",
        data: {
          claimed: session.remoteSecret !== undefined,
          showing: session.source.kind === "link" || session.source.slideshowId !== undefined,
          remotePresent: session.remotes.size > 0,
        },
      });
      return () => {
        if (session.tv !== sink) return;
        session.tv = undefined;
        session.tvLeftAt = now();
        sendToRemotes(session, { name: "tv", data: { present: false } });
      };
    },

    /** Replays a `snapshot` first; past `MAX_REMOTE_STREAMS`, the oldest stream is closed. */
    connectRemote(remoteSecret: string, sink: EventSink<RemoteEvent>): CloseStream | undefined {
      const session = live(bySecret, remoteSecret);
      if (session === undefined) return undefined;
      const [oldest] = session.remotes;
      if (oldest !== undefined && session.remotes.size >= MAX_REMOTE_STREAMS) {
        session.remotes.delete(oldest);
        oldest.close();
      }
      session.remotes.add(sink);
      if (session.remotes.size === 1) {
        session.tv?.send({ name: "remote", data: { present: true } });
      }
      sink.send({
        name: "snapshot",
        data: { tvPresent: session.tv !== undefined, state: session.state ?? null },
      });
      return () => {
        if (!session.remotes.delete(sink)) return;
        if (session.remotes.size === 0) {
          session.tv?.send({ name: "remote", data: { present: false } });
        }
      };
    },

    /** `disconnect` ends the session, whether the TV is there or not. */
    command(remoteSecret: string, command: Command): "sent" | "noSuchTv" | "tvAway" {
      const session = live(bySecret, remoteSecret);
      if (session === undefined) return "noSuchTv";
      if (command.type === "disconnect") {
        end(session);
        return "sent";
      }
      if (session.tv === undefined) return "tvAway";
      session.tv.send({ name: "command", data: command });
      return "sent";
    },

    report(tvKey: string, state: PlaybackState): "reported" | "noSuchTv" {
      const session = live(byTvKey, tvKey);
      if (session === undefined) return "noSuchTv";
      session.state = state;
      sendToRemotes(session, { name: "state", data: state });
      return "reported";
    },
  };
}
