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
}

declare module "node:path" {
  export function join(...parts: string[]): string;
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
  export function rmSync(path: string, options: { readonly recursive: boolean }): void;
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
