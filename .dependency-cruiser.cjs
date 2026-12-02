/** Module boundaries (ADR-0062). Violations that exist today are frozen in `.dependency-cruiser-known-violations.json`. */
const DOMAIN_MODULES = [
  "beats",
  "compose",
  "culling",
  "focus",
  "frame",
  "glissando-file",
  "immich",
  "import",
  "library",
  "loudness",
  "music-analysis",
  "places",
  "player",
  "qr-code",
  "sample-music",
  "server-library",
  "storage-quota",
  "video-export",
];

module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      comment: "A cycle between files makes the modules impossible to understand or move apart.",
      from: {},
      to: { circular: true },
    },
    {
      name: "domain-not-into-app",
      severity: "error",
      comment: "Domain modules are pure; the app shell depends on them, never the reverse.",
      from: {
        path: `^src/(${DOMAIN_MODULES.join("|")})/`,
        pathNot: "\\.(test|browser\\.test)\\.ts$|/testing/",
      },
      to: { path: "^src/app/" },
    },
    {
      name: "engine-not-into-app",
      severity: "error",
      comment: "The player engine, export player and share page are built without the app.",
      from: { path: "^src/(player|export-player|share-page)/", pathNot: "\\.test\\.ts$" },
      to: { path: "^src/app/" },
    },
    {
      name: "export-player-not-into-ui",
      severity: "error",
      comment:
        "The exported page's script is built without Svelte; UI code must not be pulled into it.",
      from: { path: "^src/export-player/", pathNot: "\\.test\\.ts$" },
      to: { path: "^src/ui-kit/" },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" },
    exclude: { path: "\\.d\\.ts$|^src/sw/" },
    enhancedResolveOptions: { exportsFields: ["exports"], conditionNames: ["import", "types"] },
  },
};
