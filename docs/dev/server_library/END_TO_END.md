# End to end

E2E-034 runs the agreed flow in each engine: a slideshow created on the server from Immich photos
(no original downloaded), its card under "On your Glissando server", an edit saved at the next
revision, the title slide stored over the first picture, "Keep a copy on this device" showing "Copying “title” … n %" in the header while an
Immich original is held, then putting a copy under "On this device" that opens after a reload with its title slide over
its own first picture, and a photo deleted
in Immich shown as missing. The library service and Immich are answered in the page, in memory
(`e2e/support/fake-glissando-server.ts`), so every step waits on what the screen shows.

E2E-199 refuses, then holds, the server's create: the Immich browser keeps its selection under
the "isn't answering" notice (no sideways scrolling at 320 to 1194 px, light and dark), then
"Add 3" stays busy until the slideshow's screen opens ([NEW_SLIDESHOW_HOME.md](NEW_SLIDESHOW_HOME.md)).

E2E-155 answers a discovery whose `minClient` is newer than the app: the update toast shows and
there is no server shelf.
