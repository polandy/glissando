/** Node's modules the service uses, declared rather than pulling in all of Node's types. */

declare module "node:sqlite" {
  export type SQLInputValue = null | number | bigint | string | Uint8Array;
  export type SQLOutputValue = null | number | bigint | string | Uint8Array;

  export interface StatementSync {
    run(...parameters: SQLInputValue[]): { changes: number | bigint };
    get(...parameters: SQLInputValue[]): Record<string, SQLOutputValue> | undefined;
    all(...parameters: SQLInputValue[]): Record<string, SQLOutputValue>[];
  }

  export class DatabaseSync {
    constructor(path: string, options?: { readonly enableForeignKeyConstraints?: boolean });
    exec(sql: string): void;
    prepare(sql: string): StatementSync;
    close(): void;
  }
}

declare module "node:http" {
  export interface IncomingMessage extends AsyncIterable<Uint8Array> {
    readonly method?: string;
    readonly url?: string;
    readonly headers: Readonly<Record<string, string | string[] | undefined>>;
    destroy(): void;
  }

  export interface ServerResponse {
    writeHead(status: number, headers: Readonly<Record<string, string>>): void;
    write(chunk: string): boolean;
    /** `finished`: the answer was handed to the operating system. */
    end(body: Uint8Array | string | undefined, finished: () => void): void;
    end(body?: Uint8Array | string): void;
    /** "close": the response ended, or the client went away before. */
    once(event: "close", listener: () => void): void;
    /** True once the client went away; its "close" has then already fired. */
    readonly destroyed: boolean;
    /** Bytes written that the client has not taken yet. */
    readonly writableLength: number;
    /** Closes the connection without finishing the answer. */
    destroy(): void;
  }

  export interface Server {
    listen(port: number, host: string, listening: () => void): void;
    close(closed: () => void): void;
    readonly listening: boolean;
    address(): { readonly port: number } | string | null;
    once(event: "connection", listener: (socket: ClosingSocket) => void): void;
    closeAllConnections(): void;
  }

  export interface ClosingSocket {
    once(event: "close", listener: () => void): void;
  }

  export function createServer(
    listener: (request: IncomingMessage, response: ServerResponse) => void,
  ): Server;
}

declare module "node:crypto" {
  export function randomUUID(): string;
  export function randomBytes(size: number): Uint8Array;
  export interface Hash {
    update(chunk: Uint8Array): Hash;
    digest(encoding: "hex"): string;
  }
  export function createHash(algorithm: "sha256"): Hash;
}

declare module "node:path" {
  export function join(...parts: string[]): string;
  export function basename(path: string): string;
}

declare module "node:process" {
  const process: {
    /** Node, the script, then the command line's own arguments. */
    readonly argv: readonly string[];
    readonly env: Readonly<Record<string, string | undefined>>;
    readonly stdout: { write(text: string): void };
    readonly stderr: { write(text: string): void };
    exit(code: number): never;
    on(signal: "SIGTERM" | "SIGINT", handler: () => void): void;
    on(event: "uncaughtException" | "unhandledRejection", handler: (reason: unknown) => void): void;
  };
  export default process;
}

declare module "node:fs" {
  export function mkdtempSync(prefix: string): string;
  export function writeFileSync(
    path: string,
    data: string | Uint8Array,
    options?: { readonly flag: "wx" },
  ): void;
  export function rmSync(
    path: string,
    options: { readonly recursive?: boolean; readonly force?: boolean },
  ): void;
  export function existsSync(path: string): boolean;
  export function mkdirSync(path: string, options?: { readonly recursive: boolean }): void;
  export function copyFileSync(from: string, to: string): void;
  /** Times in seconds since the epoch. */
  export function utimesSync(path: string, accessed: number, modified: number): void;
  export function symlinkSync(target: string, path: string): void;
  export function renameSync(from: string, to: string): void;
  export function openSync(path: string, flags: "r"): number;
  export function fsyncSync(descriptor: number): void;
  export function closeSync(descriptor: number): void;
  export function statSync(path: string): { readonly size: number };
  export interface Dirent {
    readonly name: string;
    isDirectory(): boolean;
  }
  export function readdirSync(path: string): string[];
  export function readdirSync(path: string, options: { readonly withFileTypes: true }): Dirent[];
  export function readFileSync(path: string | URL): Uint8Array<ArrayBuffer>;
  export function readFileSync(path: string | URL, encoding: "utf8"): string;
  export interface WriteStream {
    write(chunk: Uint8Array, written: (error?: Error | null) => void): boolean;
    end(finished: (error?: Error | null) => void): void;
    destroy(): void;
    on(event: "error", listener: (error: Error) => void): WriteStream;
  }
  export function createWriteStream(path: string, options: { readonly flags: "wx" }): WriteStream;
  export function createReadStream(
    path: string,
    options: { readonly start?: number; readonly end?: number },
  ): AsyncIterable<Uint8Array>;
}

declare module "node:fs/promises" {
  /** Answers the first folder it made, or undefined when all were there. */
  export function mkdir(
    path: string,
    options: { readonly recursive: boolean },
  ): Promise<string | undefined>;
  export interface FileHandle {
    sync(): Promise<void>;
    close(): Promise<void>;
  }
  export function open(path: string, flags: "r"): Promise<FileHandle>;
  export function readdir(path: string): Promise<string[]>;
  export function rename(from: string, to: string): Promise<void>;
  export function rm(
    path: string,
    options: { readonly recursive?: boolean; readonly force: boolean },
  ): Promise<void>;
  export function stat(
    path: string,
  ): Promise<{ readonly size: number; readonly mtimeMs: number; isDirectory(): boolean }>;
}

declare module "node:os" {
  export function tmpdir(): string;
}

declare module "node:net" {
  export interface Socket {
    once(event: "connect", listener: () => void): void;
    write(chunk: string): boolean;
    destroy(): void;
  }
  export function connect(port: number, host: string): Socket;
}

declare module "node:stream" {
  export class Readable implements AsyncIterable<Uint8Array> {
    static from(chunks: AsyncIterable<Uint8Array>): Readable;
    [Symbol.asyncIterator](): AsyncIterator<Uint8Array>;
  }
}

declare module "node:stream/promises" {
  import type { Readable } from "node:stream";
  import type { ServerResponse } from "node:http";
  /** Resolves once `source` is written to `destination`, waiting on its backpressure. */
  export function pipeline(source: Readable, destination: ServerResponse): Promise<void>;
}
