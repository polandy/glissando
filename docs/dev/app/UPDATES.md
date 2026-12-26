# Updates

How a new version of the app takes over. The service worker's rule: ADR-0005. The status bar's look
and texts: [INSTALLING_AND_OFFLINE.md](INSTALLING_AND_OFFLINE.md).

- **Taking over**: "Reload now" (or "Reload to update" in the settings) asks the waiting version to
  take over, then this tab reloads into the new version; other tabs keep running their version until
  their next start. E2E-139 runs the cycle with two real builds: the e2e preview on port 4175 serves
  a second build of the same sources, built as another commit, to a browser carrying a cookie
  (`e2e/support/next-build-plugin.ts`).
- **Held back while a reload would lose work**: neither the status bar nor the settings offer the
  reload then; both say what to finish first. The button is back once the work has ended. Case:
  E2E-208.
- **What counts as such work**, in this tab (`app/unfinished-work/unfinished-work.ts`):
  - bringing pictures into a new slideshow, from the choice of the files until its import ends
    (ADR-0069);
  - making a server slideshow from Immich pictures;
  - loading the demo slideshow, and opening a `.glissando` file;
  - saving one slideshow, or all of them, as a file;
  - a copy from or to the Glissando server;
  - an "Add media" selection that holds or still reads pictures. An "Add media" without pictures
    does not count.
