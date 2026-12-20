#!/usr/bin/env node
// Measures the would-be embed library (ADR-0066): bundles compose, the export player and the
// lazily loaded focus part as ESM with each worker as a file of its own, then prints raw and gzip
// sizes by kind (script, WebAssembly, model) and the modules each part pulls in. `--timing` adds
// how long focus detection takes on synthetic pictures.
// Usage: `node scripts/measure-embed.mjs [--modules] [--timing]`.
/* global process, console, URL, TextEncoder */
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { build } from "vite";
import { measureFocusTiming } from "./measure-embed-focus.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const VIRTUAL_PREFIX = "virtual:embed-measure/";
const INLINE_WORKER_QUERY = "?worker&inline";
const FILE_WORKER_QUERY = "?worker";
const KIB = 1024;
/** Files the player page loads beside its script; the embed ships them as assets. */
const PAGE_ASSETS = [
  "src/export-player/page.css",
  "src/styles/tokens.css",
  "assets/fonts/instrumentsans-latin-wght400-600.woff2",
];

/** Each part's entry, as the facade (src/embed/) would import it. */
const PARTS = {
  compose: [
    'export { composeSlideshow } from "/src/compose/compose-slideshow.ts";',
    'export { buildStoredSlideshow } from "/src/compose/build-stored-slideshow.ts";',
  ],
  player: [
    'export { createPagePlayer } from "/src/export-player/page-player.ts";',
    'export { createPageView } from "/src/export-player/page-view.ts";',
    'export { MutableMusicOutput } from "/src/export-player/mutable-music-output.ts";',
  ],
};
PARTS.embed = [...PARTS.compose, ...PARTS.player];
/** Loaded only when a slideshow lacks focus: the detector, its worker, kernels and models. */
PARTS.focus = [
  'export { WorkerFocusDetector, startFocusWorker } from "/src/focus/worker-focus-detector.ts";',
];
/** The parts the embed ships; compose and player are inside `embed`. */
const SHIPPED_PARTS = ["embed", "focus"];
/** The only part allowed to carry WebAssembly (ADR-0066). */
const WASM_PART = "focus";

/** Code the embed must not carry (ADR-0066): app shell, storage, service worker, WASM outside focus. */
const FORBIDDEN_CODE = {
  indexedDB: /\bindexedDB\b/,
  serviceWorker: /\bserviceWorker\b/,
  WebAssembly: /\bWebAssembly\b/,
  "blob: worker": /URL\.createObjectURL\([^)]*\)[^;]{0,80}new Worker|new Worker\([^)]*blob/,
};
const FORBIDDEN_MODULES = {
  svelte: /node_modules\/svelte\//,
  "src/app": /\/src\/app\//,
  "src/sw": /\/src\/sw\//,
  "src/storage": /\/src\/(storage|idb)[^/]*\//,
  ".svelte": /\.svelte(\?|$)/,
};

/** Serves each part's entry and turns the inline decode worker into a file of its own. */
function measurePlugin(source) {
  return {
    name: "glissando:measure-embed",
    enforce: "pre",
    resolveId(id, importer) {
      if (id.startsWith(VIRTUAL_PREFIX)) return `\0${id}`;
      if (id.endsWith(INLINE_WORKER_QUERY)) {
        return this.resolve(id.slice(0, -INLINE_WORKER_QUERY.length) + FILE_WORKER_QUERY, importer);
      }
      return null;
    },
    load(id) {
      return id.startsWith(`\0${VIRTUAL_PREFIX}`) ? source : null;
    },
  };
}

async function bundle(name) {
  const result = await build({
    configFile: false,
    root: ROOT,
    logLevel: "warn",
    publicDir: false,
    mode: "production",
    plugins: [measurePlugin(PARTS[name].join("\n"))],
    worker: { format: "es" },
    build: {
      write: false,
      cssCodeSplit: false,
      modulePreload: false,
      reportCompressedSize: false,
      rolldownOptions: {
        input: `${VIRTUAL_PREFIX}${name}`,
        preserveEntrySignatures: "strict",
        output: { format: "es" },
      },
    },
  });
  const outputs = Array.isArray(result) ? result : [result];
  return outputs.flatMap(({ output }) => output);
}

const sizeOf = (bytes) => ({
  raw: bytes.length,
  gzip: gzipSync(bytes, { level: 9 }).length,
});
const kib = (n) => `${(n / KIB).toFixed(1)} KiB`;
const bytesOf = (file) =>
  file.type === "asset" && file.source instanceof Uint8Array
    ? file.source
    : new TextEncoder().encode(textOf(file));
const shortId = (id) => id.replace(ROOT, "").replace(/^\0/, "");
const groupOf = (id) => {
  const short = shortId(id);
  const pkg = /node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(short);
  if (pkg) return `npm:${pkg[1]}`;
  const dir = /^\/?src\/([^/]+)/.exec(short);
  return dir ? `src/${dir[1]}` : short;
};

const KINDS = { ".wasm": "wasm", ".bin": "model" };
const kindOf = (fileName) => KINDS[/\.[^.]+$/.exec(fileName)?.[0]] ?? "script";
const isScript = (file) => kindOf(file.fileName) === "script" && file.fileName.endsWith(".js");
const textOf = (file) => (file.type === "chunk" ? file.code : String(file.source));
const addSize = (a, b) => ({ raw: a.raw + b.raw, gzip: a.gzip + b.gzip });
const ZERO = { raw: 0, gzip: 0 };
const line = (label, size) =>
  `  ${label.padEnd(40)} ${kib(size.raw).padStart(10)}  gzip ${kib(size.gzip)}`;

const showModules = process.argv.includes("--modules");
const shipped = new Map();
for (const name of ["compose", "player", "embed", "focus"]) {
  const files = await bundle(name);
  const moduleIds = files.flatMap((file) => (file.type === "chunk" ? file.moduleIds : []));
  const code = files.filter(isScript).map(textOf).join("\n");
  console.log(`\n== ${name} ==`);
  let total = ZERO;
  const byKind = new Map();
  for (const file of files) {
    const size = sizeOf(bytesOf(file));
    total = addSize(total, size);
    byKind.set(kindOf(file.fileName), addSize(byKind.get(kindOf(file.fileName)) ?? ZERO, size));
    console.log(line(file.fileName, size));
  }
  console.log(line("total", total));
  if (byKind.size > 1)
    for (const [kind, size] of byKind) console.log(line(`  of which ${kind}`, size));
  if (SHIPPED_PARTS.includes(name)) shipped.set(name, byKind);
  const groups = new Map();
  for (const id of moduleIds) groups.set(groupOf(id), (groups.get(groupOf(id)) ?? 0) + 1);
  console.log(
    `  modules: ${moduleIds.length} — ${[...groups].map(([group, count]) => `${group} ${count}`).join(", ")}`,
  );
  for (const [label, pattern] of Object.entries(FORBIDDEN_MODULES)) {
    const hits = moduleIds.filter((id) => pattern.test(id)).map(shortId);
    console.log(`  imports ${label}: ${hits.length === 0 ? "no" : hits.join(", ")}`);
  }
  for (const [label, pattern] of Object.entries(FORBIDDEN_CODE)) {
    const allowed = label === "WebAssembly" && name === WASM_PART ? " (allowed in this part)" : "";
    console.log(`  code mentions ${label}: ${pattern.test(code) ? "YES" : "no"}${allowed}`);
  }
  if (showModules) for (const id of moduleIds) console.log(`    ${shortId(id)}`);
}

console.log("\n== page assets (beside the script) ==");
for (const path of PAGE_ASSETS) {
  const size = sizeOf(await readFile(`${ROOT}${path}`));
  console.log(`  ${path.padEnd(52)} ${kib(size.raw).padStart(10)}  gzip ${kib(size.gzip)}`);
}

console.log("\n== shipped: embed + focus, by kind ==");
let everything = ZERO;
for (const kind of ["script", "wasm", "model"]) {
  const size = [...shipped.values()].reduce(
    (sum, byKind) => addSize(sum, byKind.get(kind) ?? ZERO),
    ZERO,
  );
  everything = addSize(everything, size);
  console.log(line(kind, size));
}
console.log(line("total (without page assets)", everything));

if (process.argv.includes("--timing")) {
  console.log("\n== focus timing (Node, synthetic pictures) ==");
  await measureFocusTiming(ROOT);
}
