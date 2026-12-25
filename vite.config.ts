import { env } from "node:process";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";
import { buildInfoPlugin } from "./build/build-info.ts";
import { demoSlideshowConfigPlugin } from "./build/demo-slideshow-config.ts";
import { committedLicensesPlugin } from "./build/committed-licenses.ts";
import { exportPlayerPlugin } from "./build/export-player-plugin.ts";
import { filePagePlugin } from "./build/file-page-plugin.ts";
import { pinnedThemePlugin } from "./build/pinned-theme-script.ts";
import { remotePagePlugin } from "./build/remote-page-plugin.ts";
import { sampleMusicConfigPlugin } from "./build/sample-music-config.ts";
import { serviceWorkerPlugin } from "./build/service-worker-plugin.ts";
import { sharePagePlugin } from "./build/share-page-plugin.ts";
import { nextBuildPluginsFor } from "./e2e/support/next-build-plugin.ts";
import { tvStreamPluginsFor } from "./e2e/support/tv-stream-plugin.ts";
// Every module this config loads imports with explicit file extensions (ADR-0026).
import { setCoarsePointer } from "./src/app/testing/coarse-pointer-command.ts";
import { dispatchTouch, endTouchInput } from "./src/app/testing/touch-input-command.ts";
import {
  fakeRemoteStreamPlugin,
  nextFakeRemoteCommand,
  sendFakeRemoteEvent,
  serveFakeRemoteApi,
  stopFakeRemoteApi,
} from "./src/remote-page/testing/fake-remote-api-command.ts";
import { oneScriptWorkersPlugin } from "./src/testing/one-script-workers-plugin.ts";
import {
  releaseFakeSharePicture,
  serveFakeShareApi,
  stopFakeShareApi,
} from "./src/share-page/testing/fake-share-api-command.ts";
import {
  nextFakeTvReport,
  sendFakeTvEvent,
  serveFakeTvApi,
  stopFakeTvApi,
} from "./src/share-page/testing/fake-tv-api-command.ts";
import { THIRD_PARTY_LICENSES_FILE } from "./src/app/settings/third-party-licenses.ts";

const BROWSER_TESTS = "src/**/*.browser.test.ts";
/** Chromium stays `(hover: none)` once touch emulation ran, so these get a page of their own. */
const TOUCH_EMULATION_TESTS = [
  "src/styles/touch-targets.browser.test.ts",
  "src/app/screens/slideshow-screen-touch-targets.browser.test.ts",
  "src/app/guards/editors-touch-targets.browser.test.ts",
  "src/app/guards/surfaces-touch-targets.browser.test.ts",
  "src/app/guards/sheets-touch-targets.browser.test.ts",
  "src/app/screens/slideshow/PictureStrip.touch.browser.test.ts",
  "src/app/import/music-step-title.touch.browser.test.ts",
];

export default defineConfig({
  // Relative, so the same build runs from any static host path (ADR-0005).
  base: "./",
  // Ships the licence of every bundled dependency, among them mediabunny's MPL-2.0 (ADR-0015).
  build: { license: { fileName: THIRD_PARTY_LICENSES_FILE } },
  plugins: [
    svelte(),
    buildInfoPlugin(),
    demoSlideshowConfigPlugin(),
    pinnedThemePlugin(),
    exportPlayerPlugin(),
    filePagePlugin(),
    sharePagePlugin(),
    remotePagePlugin(),
    sampleMusicConfigPlugin(),
    committedLicensesPlugin(),
    serviceWorkerPlugin(),
    // Only the Playwright web servers turn this on; e2e/support/fake-tv-api.ts needs it.
    ...tvStreamPluginsFor(env),
    // Only the update-cycle web server turns this on (E2E-139).
    ...nextBuildPluginsFor(env),
  ],
  test: {
    // Measured only, no threshold yet; `npm run coverage` writes coverage/.
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,svelte}", "server/**/*.ts", "build/**/*.ts"],
      exclude: ["**/*.test.ts", "**/*.browser.test.ts", "**/testing/**", "**/*.d.ts"],
      reporter: ["text-summary", "json-summary"],
    },
    // e2e/ belongs to Playwright.
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: [
            "src/**/*.test.ts",
            "build/**/*.test.ts",
            "scripts/**/*.test.ts",
            "eslint-rules/**/*.test.ts",
            "server/**/*.test.ts",
          ],
          exclude: [BROWSER_TESTS],
        },
      },
      {
        // WebGL and the DOM only exist in a browser; these run in each engine CI supports.
        extends: true,
        plugins: [fakeRemoteStreamPlugin(), oneScriptWorkersPlugin()],
        test: {
          name: "browser",
          setupFiles: ["src/testing/browser-setup.ts"],
          include: [BROWSER_TESTS],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            commands: {
              setCoarsePointer,
              dispatchTouch,
              endTouchInput,
              serveFakeShareApi,
              stopFakeShareApi,
              releaseFakeSharePicture,
              serveFakeTvApi,
              sendFakeTvEvent,
              nextFakeTvReport,
              stopFakeTvApi,
              serveFakeRemoteApi,
              sendFakeRemoteEvent,
              nextFakeRemoteCommand,
              stopFakeRemoteApi,
            },
            instances: [
              { browser: "chromium", exclude: TOUCH_EMULATION_TESTS },
              {
                browser: "chromium",
                name: "browser (chromium-touch)",
                include: TOUCH_EMULATION_TESTS,
              },
              // Headless Firefox in CI has no WebGL or audio output; these need one or the other.
              {
                browser: "firefox",
                exclude: [
                  "src/player/webgl/**",
                  "src/player/browser/web-audio-unlock.browser.test.ts",
                  "src/video-export/browser/run-video-export.browser.test.ts",
                  "src/video-export/browser/run-video-export-failure.browser.test.ts",
                  "src/video-export/browser/clip-decode.browser.test.ts",
                  "src/video-export/browser/decode-clip-sound.browser.test.ts",
                  "src/app/clip-editor/clip-scrub.browser.test.ts",
                  "src/app/clip-editor/read-clip-peaks.browser.test.ts",
                  "src/player/create-frame-player.browser.test.ts",
                  "src/player/create-frame-player-video.browser.test.ts",
                  "src/compose/compose-chapters.browser.test.ts",
                  "src/export-player/page-player.browser.test.ts",
                ],
              },
              { browser: "webkit" },
            ],
          },
        },
      },
    ],
  },
});
