// The focus part of the embed measurement (ADR-0066): how long the detectors take to load and to
// answer, in Node on synthetic pictures only. Loads the TypeScript sources through Vite.
/* global console, performance */
import { readFile } from "node:fs/promises";
import { createServer } from "vite";

// The size the app detects on: its thumbnail bound (src/import/downscale.ts), landscape 3:2.
const WIDTH = 480;
const HEIGHT = 320;
const RUNS = 5;
const SEED = 20261220;
const MODELS = {
  cascade: "src/focus/facefinder.bin",
  network: "src/focus/yolox-nano.bin",
  kernels: "src/focus/onnx/object-kernels.wasm",
};

/** A deterministic 0..1 sequence, so every run measures the same pictures. */
function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/** Synthetic pictures: none has a face, so each runs the cascade, the network and scenery. */
function syntheticPictures() {
  const picture = (paint) => {
    const data = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
    for (let y = 0; y < HEIGHT; y++) {
      for (let x = 0; x < WIDTH; x++) {
        const [r, g, b] = paint(x, y);
        data.set([r, g, b, 255], (y * WIDTH + x) * 4);
      }
    }
    return { width: WIDTH, height: HEIGHT, data };
  };
  const noise = seeded(SEED);
  const grass = seeded(SEED + 1);
  return {
    "flat grey": picture(() => [128, 128, 128]),
    noise: picture(() => [noise() * 255, noise() * 255, noise() * 255]),
    "blue sky over grass": picture((_, y) =>
      y < HEIGHT / 3 ? [110, 160, 230] : [40 + grass() * 60, 120 + grass() * 80, 30 + grass() * 40],
    ),
  };
}

const ms = (start) => performance.now() - start;
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** Prints load and per-picture times for the WASM kernels and the TypeScript fallback. */
export async function measureFocusTiming(root) {
  const server = await createServer({
    configFile: false,
    root,
    logLevel: "warn",
    appType: "custom",
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  try {
    const load = (path) => server.ssrLoadModule(`/${path}`);
    const [{ detectFocus }, { parseOnnx }, { unpackCascade }, { loadWasmNetwork }, { runOnnx }] =
      await Promise.all(
        [
          "src/focus/detect-focus.ts",
          "src/focus/onnx/onnx-model.ts",
          "src/focus/pico.ts",
          "src/focus/onnx/wasm-runner.ts",
          "src/focus/onnx/run-onnx.ts",
        ].map(load),
      );
    const bytes = Object.fromEntries(
      await Promise.all(
        Object.entries(MODELS).map(async ([name, path]) => [
          name,
          await readFile(`${root}${path}`),
        ]),
      ),
    );
    let start = performance.now();
    const cascade = unpackCascade(new Int8Array(bytes.cascade));
    const graph = parseOnnx(new Uint8Array(bytes.network));
    const wasm = await loadWasmNetwork(graph, bytes.kernels);
    const loadMs = ms(start);
    console.log(
      `  models loaded (cascade, network parse, kernels, weights): ${loadMs.toFixed(0)} ms`,
    );
    const runners = {
      wasm,
      js: (input) => runOnnx(graph, input),
    };
    const [{ findFocus }, { greyFromRgba }, { objectFocus }, { sceneryFocus }] = await Promise.all(
      [
        "src/focus/find-focus.ts",
        "src/focus/grey-image.ts",
        "src/focus/object-focus.ts",
        "src/focus/scenery-focus.ts",
      ].map(load),
    );
    const steps = {
      faces: (image) => findFocus(greyFromRgba(image.data, image.width, image.height), cascade),
      objects: (image) => objectFocus(image, wasm),
      scenery: (image) => sceneryFocus(image),
    };
    for (const [name, image] of Object.entries(syntheticPictures())) {
      const split = Object.entries(steps).map(([step, run]) => {
        const times = Array.from({ length: RUNS }, () => {
          const begin = performance.now();
          run(image);
          return ms(begin);
        });
        return `${step} ${median(times).toFixed(0)} ms`;
      });
      console.log(`  ${name.padEnd(20)} wasm median by step: ${split.join(", ")}`);
      for (const [runner, objects] of Object.entries(runners)) {
        const times = [];
        let focus;
        for (let run = 0; run < (runner === "js" ? 1 : RUNS); run++) {
          start = performance.now();
          focus = detectFocus(image, { cascade, objects });
          times.push(ms(start));
        }
        console.log(
          `  ${name.padEnd(20)} ${runner.padEnd(4)} first ${times[0].toFixed(0).padStart(5)} ms, median ${median(times).toFixed(0).padStart(5)} ms → ${focus.kind}`,
        );
      }
    }
  } finally {
    await server.close();
  }
}
