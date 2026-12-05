/** Node's modules the literal index uses; the project's types describe the browser only. */

declare module "node:fs" {
  export function globSync(
    patterns: readonly string[],
    options: { cwd: string; exclude: readonly string[] },
  ): string[];
  export function readFileSync(path: string, encoding: "utf8"): string;
}

declare module "node:path" {
  export function join(...parts: string[]): string;
  export function resolve(...parts: string[]): string;
  export function parse(path: string): { root: string };
}
