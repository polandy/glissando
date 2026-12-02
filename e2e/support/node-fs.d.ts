/** Node's fs, path and zlib parts the cases use; the project's types describe the browser only. */
declare module "node:fs" {
  export function readFileSync(path: URL | string): Uint8Array<ArrayBuffer>;
}

declare module "node:fs/promises" {
  export function mkdir(path: string, options: { recursive: true }): Promise<string | undefined>;
  export function writeFile(path: string, data: Uint8Array): Promise<void>;
}

declare module "node:path" {
  export function join(...parts: string[]): string;
  export function dirname(path: string): string;
}

declare module "node:zlib" {
  export function deflateSync(data: Uint8Array): Uint8Array<ArrayBuffer>;
}

declare module "node:process" {
  export const env: Readonly<Record<string, string | undefined>>;
}
