# Todo / roadmap

One line per item, newest at the end. A finished item is deleted.

## Open

- **HIGH** Firefox page crash in the browser tests, seen once on CI ("The firefox page crashed while running tests", right after `share-page` and `share-page-tv` passed, no browser output logged). Not the decode worker's termination that took WebKit down: Firefox has no WebGL2 in the CI image, so its share page draws with the DOM fallback and starts no decode worker. Not reproduced locally on 4 CPUs (decoder start-and-dispose sweep and the share-page files, 4 runs each). The `vitest (firefox)` job now logs the browser's output: read its `[err]` lines on the next crash.
- A full WebKit browser-test run can hang in `share-page.browser.test.ts` (seen once locally: every other file done, then silence). No stack yet; the next step is one from the stalled web process.
- Report upstream that WebKit crashes the page while module workers with several modules start under Playwright (`docs/dev/workflow/TESTING.md`), and check it again when the Playwright image moves: once it is gone, `src/testing/one-script-workers-plugin.ts` can go.
