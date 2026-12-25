# Todo / roadmap

One line per item, newest at the end. A finished item is deleted.

## Open

- **HIGH** Firefox page crash in the browser tests, seen once on CI ("The firefox page crashed while running tests", right after `share-page` and `share-page-tv` passed, no browser output logged). Not the decode worker's termination that took WebKit down: Firefox has no WebGL2 in the CI image, so its share page draws with the DOM fallback and starts no decode worker. Not reproduced locally on 4 CPUs (decoder start-and-dispose sweep and the share-page files, 4 runs each). The `vitest (firefox)` job now logs the browser's output: read its `[err]` lines on the next crash.
- A full WebKit browser-test run can hang in `share-page.browser.test.ts` (seen once locally: every other file done, then silence). No stack yet; the next step is one from the stalled web process.
- Report upstream that WebKit crashes the page while module workers with several modules start under Playwright (`docs/dev/workflow/TESTING.md`), and check it again when the Playwright image moves: once it is gone, `src/testing/one-script-workers-plugin.ts` can go.
- `platform.browser.test.ts` ("seeks a song that resumes further from where it paused") failed once locally in Firefox, with three full browser suites running side by side: `reallyPlaying` returns on the `playing` event, but the position was not readable yet. Not seen on CI. Find what settles last there and wait on that.
- `share-page-tv.browser.test.ts` ("pairs by its code, …") failed once locally in Firefox on an overloaded host: `page.unroute` in `stopFakeTvApi` answered `NS_BINDING_ABORTED`, probably because a request of the page was still open. Not seen on CI, not reproduced in 6 runs. End the page's requests before the routes go.
