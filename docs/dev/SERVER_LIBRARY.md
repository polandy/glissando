# SERVER_LIBRARY.md — Slideshows on the Glissando server

Slideshows stored by the self-hosted Glissando, their pictures linked from Immich (ADR-0018).
The approved mockup: https://claude.ai/artifact/LMg64KXScDNzDHzuJTHx6B. Immich itself:
`docs/dev/app/IMMICH.md` and ADR-0013.

| Section                                                             | What it covers                                                                |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| [The server document](server_library/SERVER_DOCUMENT.md)            | The JSON document shared by app and server                                    |
| [The HTTP API](server_library/HTTP_API.md)                          | Requests, revisions, music and beats, limits                                  |
| [The service](server_library/SERVICE.md)                            | Config, storage, ports and logging                                            |
| [The image](server_library/IMAGE.md)                                | The container image, entrypoint and its image test                            |
| [In the app](server_library/IN_THE_APP.md)                          | Availability, memory, library screen, slideshow screen, playing and exporting |
| [Where a new slideshow lives](server_library/NEW_SLIDESHOW_HOME.md) | The wizard's "Where should it live?" and its server mode                      |
| [Files from this device](server_library/DEVICE_FILES.md)            | Adding device files to a server slideshow through a device copy               |
| [Focus](server_library/FOCUS.md)                                    | The server's own background focus pass, sharing a worker with the device one  |
| [End to end](server_library/END_TO_END.md)                          | The agreed end-to-end flow                                                    |
| [Music files](server_library/MUSIC_FILES.md)                        | Hash-named music file store on the data directory                             |
