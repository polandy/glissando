# Settings

`settings/SettingsSheet.svelte`, opened by the gear on the start screen. Like the player it is
a route with its own history entry, so ✕, a tap on the scrim, Esc and the browser or phone back
gesture all close it the same way: by going back (in the Links step, Esc and back lead to the settings). A native modal dialog (focus trapped, the page
behind inert, focus back on the gear when closed): above 720 px viewport width a 380 px panel at
the top right, narrower a bottom sheet. Radio groups, three with the server library on, else two
(`components/RadioGroup.svelte`: one tab stop, arrows and Home/End move the choice with the
focus), the Picture frame and Immich groups (server library on), the Links group (server library on or
offline), the Backup group (always), the
version group, the footnote
"Applies at once and is stored on this device" and a row of four links, wrapping when narrow:
"Documentation", "Source code on GitHub", "Open-source licences" and, always last, "Self-hosting
and Immich" (the self-hosting guide — the one place that tells a user without a server how Immich
comes in):

- **Appearance**: "Same as device" (hint "Light or dark, following the system setting"),
  "Light", "Dark" — the theme preference ([THEMES.md](THEMES.md)).
- **Language**: "Same as browser" (hint "Currently German" or "Currently English", what the
  browser languages pick), "Deutsch", "English" — the language preference ([LANGUAGES.md](LANGUAGES.md)).
- **Slideshows** (`settings/SlideshowHintGroup.svelte`), always: a plain notice, no control,
  "Picture length, music and mood are set in each slideshow. Open it from the library."
- **Quality of server slideshows**, only while the server library is on: "Automatic" (hint
  "Currently Standard · this screen has 1280 pixels on its short edge" — what it picks now and
  why), "Standard" ("1440 px · Starts at once, sharp on phones and laptops"), "Large" ("4K · Sharp
  on large screens; prepares pictures before it starts") — the one size scale Small / Standard /
  Large the export sheets use too (`sizeScale.*`). Automatic plays 4K only when the screen's short edge in
  device pixels (screen size × `devicePixelRatio`, `screenShortEdge` in
  `settings/playback-quality.ts`) is at least 2160, the 4K rendition's own short edge. What a server slideshow then does before
  it plays: [PREPARING.md](PREPARING.md), ADR-0027.
- **Backup** (`settings/BackupGroup.svelte`), always: "Save all slideshows" downloads one ZIP,
  `Glissando slideshows <day>.zip`, with a `.glissando` file per slideshow on this device (equal
  titles get " (2)", …), built by `ExportJob.startAll` with the export indicator showing the
  overall progress; with no slideshow it only says so. Server slideshows are not in it: the
  server's backup is a command ([self-hosting](../../user/self-hosting.md)). Case: E2E-164; the ZIP's entries and the
  " (2)" names are checked in `export-job.test.ts`.
- **Picture frame** (`settings/FrameSettingsGroup.svelte`), only while the server library is on:
  "Set up a picture frame" opens the frame's set-up screen ([FRAME.md](FRAME.md)); the switch
  "Show the card on the start page" (sub-line "Shown above your slideshows" or "Hidden in this
  browser") shows or hides the start screen's card, kept in this browser.
- **Immich** (`immich/ImmichSettingsGroup.svelte`), only while the server library is on: read-only,
  see [IMMICH.md](IMMICH.md). Without a server the group is absent; the "Self-hosting and Immich"
  link stands in for it.
- **Links** (`settings/LinksGroup.svelte`), while the server library is on or offline: "Links to
  slideshows on a device" replaces the sheet's content with the list of every such link, to copy one or
  turn it off ([share_link/LINK_LIST.md](../share_link/LINK_LIST.md)). Its Back, Esc and the back
  gesture return here, with the focus on the row; it waits, dimmed, for the server.
- **Version** (`settings/VersionGroup.svelte`): "Glissando 0.0.2" and below it, in mono, the
  abbreviated commit and its date ("416d018 · 12/10/2026"). While a new version waits the box
  turns peach and offers "Reload to update", the same as the status bar's "Reload now";
  while a reload would lose an import, an export or a kept selection, it says "New version ready ·
  finish importing, saving or adding first, then reload" instead of the button
  ([UPDATES.md](UPDATES.md)). The build puts the version from
  `package.json` and the commit into the app (`build/build-info.ts`): from
  `GLISSANDO_COMMIT` and `GLISSANDO_COMMIT_DATE` where both are set, otherwise from git; a build
  that can name neither fails. The image's build context leaves `.git` out, so
  `deploy/build-image.sh` passes both as build arguments, and `scripts/ci-image.sh` as
  environment. Below the version a row "What's new" replaces the sheet's content with the list of
  releases, with a Back arrow ([WHATSNEW_SCREEN.md](WHATSNEW_SCREEN.md)).
- **Documentation** opens the README on GitHub, **Source code on GitHub** the repository, both
  in a new tab (`settings/project-links.ts`); they need a connection, unlike the rest of the app.
- **Open-source licences** opens `third-party-licenses.md` in a new tab: the name, version and
  licence of every bundled dependency, among them mediabunny's MPL-2.0 (ADR-0015), followed by
  the committed components Vite cannot see on its own — the music decoder (ADR-0020), the
  on-device detectors (ADR-0012, ADR-0036), the self-hosted fonts ([BRAND.md](../BRAND.md)) and
  the bundled place names (ADR-0043). The build writes it, the service worker precaches it and
  answers a navigation to it with the file, so it opens offline too.

`settings/app-settings.ts` holds the three preferences: a choice is stored at once and announced to
its subscribers, a new subscriber gets the current state immediately. `main.ts` subscribes and
applies them — the theme on `<html>`, the language as `<html lang>` and the translator in effect.
