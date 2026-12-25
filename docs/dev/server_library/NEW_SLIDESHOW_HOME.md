# Where a new slideshow lives

The source answers it; nothing asks.

- **Files or a folder** chosen from the library always make a slideshow on this device
  ([NAVIGATION.md](../app/NAVIGATION.md), "A new slideshow").
- **Pictures picked in Immich** ("In Immich", then "Add n" in the Immich browser,
  `start/immich-slideshow-flow.ts`): with the server library on, the slideshow lives on the
  Glissando server and links its pictures — nothing is downloaded, tiles are Immich thumbnails,
  and the server keeps no video, so the browser lists none. Without it, the slideshow lives on
  this device and its pictures are copied in as files are: the browser goes back to the library,
  which shows "Bringing in your pictures …" until the first picture is stored, then the
  slideshow's screen. The home is fixed when the browser opens.

On the server, "Add n" links the picks (one after another, ADR-0033) and creates the document
with no song (`ServerLibrary.createSlideshow`, `server-library/save-on-server.ts`), titled by its
capture dates distinct from the titles on both shelves. Until the slideshow's screen opens,
"Add n" is disabled and busy (`aria-busy`, its loading ring), so a second tap does nothing. If the Glissando
server does not answer, no slideshow is made: the browser keeps its selection and shows above
its buttons a coral notice "Couldn't create the slideshow. Your Glissando server isn't
answering." with "Try again", which confirms the same selection again; clearing the selection
takes the notice away. Any other failure is reported as unexpected.

Leaving the browser (←, the back gesture) does not stop the creation, which has no bar or
Cancel even for many pictures: it goes on in the background, and the app stays where the user went: once made, a library on screen lists it on
its server shelf at once, and the toast "Your new slideshow is
in the library" offers "Open"; if the server does not answer, an error toast says so. A new
visit while it runs finds "Add n" still busy, with the first visit's selection.

Either way, the song suggestion and its "Chosen for you" mark run as for any new slideshow
(ADR-0067, `start/new-slideshow-song.ts`); on the server the sample song's audio is uploaded
there.

E2E-198 makes a slideshow on the server from Immich, once refused and once held; E2E-029 one on
this device.
