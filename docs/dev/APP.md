# App

The Svelte UI in `src/app/`: screens, navigation, feedback and the player overlay. Product rules
are in [SCOPE.md](SCOPE.md) (MVP, interaction rules); the engine the overlay drives is in
[PLAYER.md](PLAYER.md). Screens are presentational: data in via props, events out via callback
props; `App.svelte` and the route components in `routes/` load data and wire the callbacks.
The `src/app/` root holds only `App.svelte` and `AppOverlays.svelte`; wiring (`wiring/`), view
models of the library (`library-views/`) and cross-cutting guard tests (`guards/`) have folders.
Domain rules shared by app code live in `src/compose`, not here.

One file per section in `app/`; open only the one a change touches.

| Section                                                 | What it covers                                                        |
| ------------------------------------------------------- | --------------------------------------------------------------------- |
| [Header](app/HEADER.md)                                 | The bar on every screen, the export's and the search's progress       |
| [Screens](app/SCREENS.md)                               | Start, slideshow screen, share chooser                                |
| [Glissando file screens](app/GLISSANDO_FILE_SCREENS.md) | The file sheet, the export, opening a `.glissando` file               |
| [Library card menu](app/LIBRARY_CARD_MENU.md)           | The ⋯ menu on a start-screen card: rename, duplicate, save, delete    |
| [Editing the slideshow](app/SLIDESHOW_EDITING.md)       | Remove, select and reorder, move, add pictures, rename, transitions   |
| [Picture editor](app/PICTURE_EDITOR.md)                 | Ken Burns frames, focus, caption, duration and transition per picture |
| [TV remote](app/TV_REMOTE_SCREEN.md)                    | The remote of a TV showing the slideshow, and its states              |
| [Music editor](app/MUSIC_EDITOR.md)                     | Waveform, trim, fades                                                 |
| [Creating a slideshow](app/IMPORT_WIZARD.md)            | Taking pictures in, the suggested song; pictures that still come in   |
| [Immich](app/IMMICH.md)                                 | Pictures from Immich on the self-hosted Glissando                     |
| [Wiring](app/WIRING.md)                                 | `main.ts`, the composition root, and what it builds                   |
| [Installing and offline](app/INSTALLING_AND_OFFLINE.md) | Service worker, install hint, status line                             |
| [Updates](app/UPDATES.md)                               | Taking over a new version, and what holds it back                     |
| [Navigation](app/NAVIGATION.md)                         | Routes and history                                                    |
| [Waiting and errors](app/WAITING_AND_ERRORS.md)         | Blocking overlay, notices, dialogs                                    |
| [Player overlay](app/PLAYER_OVERLAY.md)                 | The player's controls over the slideshow                              |
| [Preparing](app/PREPARING.md)                           | The screen before a server slideshow plays, measuring and preparing   |
| [Settings](app/SETTINGS.md)                             | The settings sheet                                                    |
| [Themes](app/THEMES.md)                                 | Light, dark, system                                                   |
| [Languages](app/LANGUAGES.md)                           | German, English, the browser's pick                                   |
| [What's new](app/WHATSNEW.md)                           | The release text after an update: file, check, what the app shows     |
| [What's new: the screen](app/WHATSNEW_SCREEN.md)        | The notice on the library, the full list, when it counts as seen      |
