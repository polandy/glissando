import { build, type Plugin } from "vite";

const OK = 200;
const WORKER_REQUEST = /[?&]worker_file&type=module(?:&|$)/;
const ASSET_URL_IMPORT = /\?url$/;

/** Serves each module worker as one script, imports bundled (docs/dev/workflow/TESTING.md). */
export function oneScriptWorkersPlugin(): Plugin {
  const scripts = new Map<string, Promise<string>>();
  return {
    name: "glissando:one-script-workers",
    configureServer(server) {
      const { root } = server.config;
      server.watcher.on("all", () => {
        scripts.clear();
      });
      server.middlewares.use((request, response, next) => {
        const url = request.originalUrl ?? "";
        if (!WORKER_REQUEST.test(url)) {
          next();
          return;
        }
        const { pathname } = new URL(url, "http://localhost");
        const entry = `${root}${decodeURIComponent(pathname)}`;
        const script = scripts.get(entry) ?? bundleWorker(root, entry);
        scripts.set(entry, script);
        script.then((code) => {
          response.writeHead(OK, {
            "Content-Type": "text/javascript",
            "Cache-Control": "no-cache",
          });
          response.end(code);
        }, next);
      });
    },
  };
}

async function bundleWorker(root: string, entry: string): Promise<string> {
  const result = await build({
    configFile: false,
    root,
    logLevel: "warn",
    publicDir: false,
    mode: "test",
    plugins: [servedAssetUrls(root)],
    build: {
      write: false,
      minify: false,
      modulePreload: false,
      reportCompressedSize: false,
      target: "esnext",
      rolldownOptions: { input: entry, output: { format: "es", codeSplitting: false } },
    },
  });
  const files = [result].flat().flatMap((built) => ("output" in built ? built.output : []));
  const [script, ...others] = files;
  if (script?.type !== "chunk" || others.length > 0) {
    const names = files.map(({ fileName }) => fileName).join(", ");
    throw new Error(`the worker ${entry} must build into one script, it built into: ${names}`);
  }
  return script.code;
}

/** Leaves a worker's `?url` assets to the test server instead of the bundle. */
function servedAssetUrls(root: string): Plugin {
  return {
    name: "glissando:served-asset-urls",
    enforce: "pre",
    load(id) {
      if (!ASSET_URL_IMPORT.test(id)) return null;
      const path = id.replace(ASSET_URL_IMPORT, "").slice(root.length);
      return `export default ${JSON.stringify(path)};`;
    },
  };
}
