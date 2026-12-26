import { Readable } from "node:stream";
import { HTTP_STATUS, errorResponse, notFound, type LibraryResponse } from "./library-http";
import type { MusicRecord } from "./library-repository";
import type { ByteRange, MusicFileStore } from "./music-files";

const BYTES_UNIT = "bytes";
const RANGE_PATTERN = /^(\d*)-(\d*)$/;

/** A `Range` header: no range to honour, one satisfiable range, or one that cannot be met. */
export type RangeRequest =
  | { readonly kind: "whole" }
  | { readonly kind: "range"; readonly range: ByteRange }
  | { readonly kind: "unsatisfiable" };

/** Only a single `bytes` range is honoured; other units and range lists get the whole file. */
export function parseRange(header: string | undefined, size: number): RangeRequest {
  if (header === undefined) return { kind: "whole" };
  const [unit, spec, ...more] = header.split("=");
  if (unit?.trim().toLowerCase() !== BYTES_UNIT || spec === undefined || more.length > 0) {
    return { kind: "whole" };
  }
  if (spec.includes(",")) return { kind: "whole" };
  const match = RANGE_PATTERN.exec(spec.trim());
  if (match === null) return { kind: "unsatisfiable" };
  const [, first = "", last = ""] = match;
  if (first === "" && last === "") return { kind: "unsatisfiable" };
  if (first === "") {
    const suffix = Number(last);
    return suffix === 0 || size === 0
      ? { kind: "unsatisfiable" }
      : { kind: "range", range: { start: Math.max(size - suffix, 0), end: size - 1 } };
  }
  const start = Number(first);
  const end = last === "" ? size - 1 : Math.min(Number(last), size - 1);
  return start >= size || start > end
    ? { kind: "unsatisfiable" }
    : { kind: "range", range: { start, end } };
}

/** Whether an `If-None-Match` list names `etag` (weak comparison, `*` matches). */
function matchesEtag(header: string | undefined, etag: string): boolean {
  if (header === undefined) return false;
  return header
    .split(",")
    .map((candidate) => candidate.trim().replace(/^W\//, ""))
    .some((candidate) => candidate === "*" || candidate === etag);
}

export interface MusicReadRequest {
  readonly method: string;
  readonly headers: Readonly<Record<string, string | undefined>>;
}

/** The entity tag of a file sent as stored. */
const storedEtag = (music: MusicRecord): string => `"${music.hash}"`;

/**
 * The music's file, as `store` reads it, as a 200, 206, 304 or 416 answer; `extraHeaders` ride on
 * every one. A store that changes the bytes needs an `etag` of its own.
 */
export async function musicFileResponse(
  store: MusicFileStore,
  music: MusicRecord,
  { method, headers }: MusicReadRequest,
  extraHeaders: Readonly<Record<string, string>> = {},
  etag = storedEtag(music),
): Promise<LibraryResponse> {
  const common = {
    ...extraHeaders,
    "accept-ranges": BYTES_UNIT,
    etag,
  };
  if (matchesEtag(headers["if-none-match"], etag)) {
    return { status: HTTP_STATUS.notModified, headers: common, body: "" };
  }
  const size = await store.size(music.hash);
  if (size === undefined) return notFound();
  const wanted = parseRange(headers["range"], size);
  if (wanted.kind === "unsatisfiable") {
    return {
      ...errorResponse(HTTP_STATUS.rangeNotSatisfiable, "badRange", "no such byte range"),
      headers: {
        ...common,
        "content-type": "application/json",
        "content-range": `bytes */${size}`,
      },
    };
  }
  const range = wanted.kind === "range" ? wanted.range : undefined;
  const length = range === undefined ? size : range.end - range.start + 1;
  const answerHeaders = {
    ...common,
    "content-type": music.contentType,
    ...(range === undefined
      ? {}
      : { "content-range": `bytes ${range.start}-${range.end}/${size}` }),
  };
  const status = range === undefined ? HTTP_STATUS.ok : HTTP_STATUS.partialContent;
  if (method === "HEAD") {
    return { status, headers: { ...answerHeaders, "content-length": String(length) }, body: "" };
  }
  const chunks = await store.read(music.hash, range);
  if (chunks === undefined) return notFound();
  return { status, headers: answerHeaders, body: { readable: Readable.from(chunks), length } };
}
