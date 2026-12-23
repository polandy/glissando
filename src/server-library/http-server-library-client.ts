import type { MusicBeats } from "../beats";
import { parseMusicBeats } from "../beats/music-beats-json";
import type { MusicLoudness } from "../loudness";
import { musicLoudnessToJson, parseMusicLoudness } from "../loudness";
import type { StoredFocus } from "../library/picture-focus";
import { readStoredFocus } from "../library/read-stored-focus";
import { announcedApiVersion, apiMismatch } from "./library-api-version";
import {
  check,
  FOCUS_SUFFIX,
  jsonBody,
  LIBRARY_PATH,
  type LibraryRequests,
  libraryRequests,
  type LibraryRequestsOptions,
  MUSIC_PATH,
  requireJson,
  slideshowPath,
  SLIDESHOWS_PATH,
  throwIfUnavailable,
} from "./http-library-requests";
import type { ServerDocument } from "./server-document";
import {
  ServerLibraryIncompatibleError,
  ServerRevisionChangedError,
  type ServerLibraryClient,
  type ServerSlideshowCreated,
  type ServerSlideshowRecord,
} from "./server-library-client";
import {
  field,
  isJson,
  isRecord,
  JSON_MEDIA_TYPE,
  mismatch,
  readRecord,
  refusal,
  revision,
  text,
} from "./server-library-wire-values";

/** Under a music's path: the beats a device found in it. */
const BEATS_SUFFIX = "/beats";
/** Under a music's path: the loudness a device measured for it. */
const LOUDNESS_SUFFIX = "/loudness";
const DISCOVERY_SERVICE = "glissando-library";
const HTTP_CONFLICT = 409;
const HTTP_PRECONDITION_FAILED = 412;
const NEWER_FOCUS = "newerFocus";

/** `ServerLibraryClient` over the self-hosted Glissando's `./api/library` route. */
export class HttpServerLibraryClient implements ServerLibraryClient {
  readonly #json: LibraryRequests["json"];
  readonly #send: LibraryRequests["send"];

  constructor(options: LibraryRequestsOptions) {
    const { json, send } = libraryRequests(options);
    this.#json = json;
    this.#send = send;
  }

  async discover(): Promise<boolean> {
    const response = await this.#send("GET", LIBRARY_PATH);
    throwIfUnavailable("GET", LIBRARY_PATH, response);
    if (!response.ok || !isJson(response)) return false;
    const answer: unknown = await response.json();
    if (!isRecord(answer) || answer["service"] !== DISCOVERY_SERVICE) return false;
    const apiVersion = announcedApiVersion(answer["apiVersion"]);
    const minClient = announcedApiVersion(answer["minClient"]);
    if (apiVersion === undefined || minClient === undefined) return false;
    const mismatch = apiMismatch({ apiVersion, minClient });
    if (mismatch !== undefined) throw new ServerLibraryIncompatibleError(mismatch);
    return true;
  }

  async listSlideshows(): Promise<readonly ServerSlideshowRecord[]> {
    const answer = await this.#json("GET", SLIDESHOWS_PATH);
    const list = field(answer, "slideshows", SLIDESHOWS_PATH);
    if (!Array.isArray(list)) throw mismatch(SLIDESHOWS_PATH, "slideshows", "an array", list);
    return list.map((record: unknown) => readRecord(record, SLIDESHOWS_PATH));
  }

  async getSlideshow(id: string): Promise<ServerSlideshowRecord> {
    const path = slideshowPath(id);
    return readRecord(await this.#json("GET", path), path);
  }

  async createSlideshow(document: ServerDocument): Promise<ServerSlideshowCreated> {
    const answer = await this.#json("POST", SLIDESHOWS_PATH, jsonBody(document));
    return {
      id: text(answer, "id", SLIDESHOWS_PATH),
      revision: revision(answer, SLIDESHOWS_PATH),
    };
  }

  async replaceSlideshow(id: string, current: number, document: ServerDocument): Promise<number> {
    const path = slideshowPath(id);
    const response = await this.#send("PUT", path, {
      ...jsonBody(document),
      headers: { "content-type": JSON_MEDIA_TYPE, "if-match": `"${String(current)}"` },
    });
    if (response.status === HTTP_PRECONDITION_FAILED) {
      requireJson("PUT", path, response);
      const answer: unknown = await response.json();
      throw new ServerRevisionChangedError(readRecord(field(answer, "current", path), path));
    }
    await check("PUT", path, response);
    return revision(await response.json(), path);
  }

  async deleteSlideshow(id: string): Promise<void> {
    const path = slideshowPath(id);
    await check("DELETE", path, await this.#send("DELETE", path));
  }

  async uploadMusic(audio: Blob, mimeType: string): Promise<string> {
    const answer = await this.#json("POST", MUSIC_PATH, {
      body: audio,
      headers: { "content-type": mimeType },
    });
    return text(answer, "musicId", MUSIC_PATH);
  }

  async music(musicId: string): Promise<Blob> {
    const path = musicPath(musicId);
    const response = await this.#send("GET", path);
    await check("GET", path, response);
    return response.blob();
  }

  async musicBeats(musicId: string): Promise<MusicBeats | undefined> {
    const path = `${musicPath(musicId)}${BEATS_SUFFIX}`;
    const answer = field(await this.#json("GET", path), "beats", path);
    if (answer === null) return undefined;
    const beats = parseMusicBeats(answer);
    if (beats === undefined) throw mismatch(path, "beats", "the beats of a piece of music", answer);
    return beats;
  }

  async putMusicBeats(musicId: string, beats: MusicBeats): Promise<void> {
    const path = `${musicPath(musicId)}${BEATS_SUFFIX}`;
    const response = await this.#send("PUT", path, {
      body: JSON.stringify(beats),
      headers: { "content-type": JSON_MEDIA_TYPE },
    });
    await check("PUT", path, response);
  }

  async musicLoudness(musicId: string): Promise<MusicLoudness | undefined> {
    const path = `${musicPath(musicId)}${LOUDNESS_SUFFIX}`;
    const answer = field(await this.#json("GET", path), "loudness", path);
    if (answer === null) return undefined;
    try {
      return parseMusicLoudness(answer);
    } catch (error) {
      throw new Error(
        `${path} answered "loudness" that is not the loudness of a piece of music ` +
          `(${(error as Error).message}); the app and the Glissando server's library service differ in version`,
        { cause: error },
      );
    }
  }

  async putMusicLoudness(musicId: string, loudness: MusicLoudness): Promise<void> {
    const path = `${musicPath(musicId)}${LOUDNESS_SUFFIX}`;
    const response = await this.#send("PUT", path, {
      body: JSON.stringify(musicLoudnessToJson(loudness)),
      headers: { "content-type": JSON_MEDIA_TYPE },
    });
    await check("PUT", path, response);
  }

  async slideshowFocus(slideshowId: string): Promise<ReadonlyMap<string, StoredFocus>> {
    const path = `${slideshowPath(slideshowId)}${FOCUS_SUFFIX}`;
    const answer = field(await this.#json("GET", path), "focus", path);
    if (!isRecord(answer)) throw mismatch(path, "focus", "an object of StoredFocus", answer);
    const result = new Map<string, StoredFocus>();
    for (const [assetId, value] of Object.entries(answer)) {
      result.set(assetId, readStoredFocus(value, `${path}.${assetId}`));
    }
    return result;
  }

  async putPictureFocus(
    slideshowId: string,
    assetId: string,
    stored: StoredFocus,
  ): Promise<"stored" | "newerKept"> {
    const path = `${slideshowPath(slideshowId)}${FOCUS_SUFFIX}/${encodeURIComponent(assetId)}`;
    const response = await this.#send("PUT", path, {
      body: JSON.stringify(stored),
      headers: { "content-type": JSON_MEDIA_TYPE },
    });
    if (
      response.status === HTTP_CONFLICT &&
      (await refusal(response.clone())).code === NEWER_FOCUS
    ) {
      return "newerKept";
    }
    await check("PUT", path, response);
    return "stored";
  }
}

function musicPath(id: string): string {
  return `${MUSIC_PATH}/${encodeURIComponent(id)}`;
}
