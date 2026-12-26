# User guide

## Get Glissando

Open <https://polandy.github.io/glissando/> and install it: **Add to Home Screen** on a phone or
tablet, the **install icon** in the address bar on a computer. After the first load it works
without internet. If you use a self-hosted Glissando, open its address instead
([self-hosting](self-hosting.md)).

Nothing to show yet? On <https://polandy.github.io/glissando/>, an empty library offers the
**See Glissando in action** card above **New slideshow**. It downloads a demo slideshow (about
32 MB) with its own pictures, video clips and music; once loaded, it plays offline like any
other slideshow. A self-hosted Glissando has no demo.

## Make a slideshow

1. **New slideshow** and choose pictures and videos. If there is more than one place to choose from,
   Glissando asks **Where are the pictures?** first: on this device, in a folder on this device (with its
   subfolders), or in Immich (on a self-hosted Glissando: its JPEG pictures, found by day, album, person,
   folder, favourites or month). They are ordered by capture date, and your pictures stay untouched.
   With files or a folder, the slideshow opens as soon as the first picture is in, and the rest join it. It
   also gets one of the sample songs by itself (see **Add music**). Its
   screen counts them in; meanwhile you can play, sort and remove. If you go elsewhere before the first
   picture is in, a message tells you when the slideshow is in the library, and **Open** takes you there. If
   none of the files can be read as a picture, no slideshow is made and the library says why. Keep the
   tab open until all are in: closing or reloading it ends the import with the pictures it has. **Stop** ends
   it early and keeps what is in. At the end, blurry and nearly identical pictures you have not moved or edited
   leave the slideshow and are offered as set aside. Until then you cannot start another new slideshow.
   On a computer you can instead drop pictures, videos or a folder onto the library: they make a new
   slideshow the same way. A dropped Glissando file opens when it is alone; among pictures it is left out.
   From Immich, pick the pictures and tap **Add**: that makes the slideshow, nothing more is asked. With a
   Glissando server it lives there and links its pictures, and its screen opens at once; if the server
   doesn't answer, the pictures stay picked and **Try again** makes it. If you go back meanwhile, it is
   still made, and a message offers **Open** (or says the server didn't answer). Without one, the pictures are copied
   to this device as files are, and the slideshow opens once the first is in.
2. **Add music**: a new slideshow already gets one of the sample songs that come with Glissando
   (offline, only one already on this device). It is downloaded without asking (about 4 MB) and, as the
   only song, repeats to the end of the slideshow; "Chosen for you" marks it until you change the
   music. While it is on its way, **Music** reads "Choosing a song …"; music you add, remove or change
   meanwhile wins. If it cannot be downloaded, or you reload before it arrives, the slideshow has no
   music. To add music yourself, tap **Music** on the slideshow's screen, then **Add a song**. Choose from the nine sample songs, or add
   your own in any common format (MP3, M4A, Ogg, FLAC, WAV …), up to 20 minutes long and 200 MB
   each. Pick the part of the song to use; the slideshow is timed to fit it. Several songs work too,
   automatically matched in loudness so none plays louder than the rest; the music editor lets you
   listen and adjust that (in WebKit browsers on Linux, such as GNOME Web, songs are not turned up
   above their recorded volume, neither by this matching nor by a song's volume control). It shows the essentials first: your songs (with **Add a song** as the last
   row), a bar showing how long the music and the pictures run, the picture length (tap it to
   set it in the Mood sheet) with one line saying how pictures and music fit, and **Repeat the music**. Turn on **Details** in its top
   bar for the crossfades in that bar, the waveform, volume, beat and fades. The small **i** buttons
   explain a setting when you tap them.
3. **Name it.** The slideshow is named for you with the month the pictures were taken in
   ("July 2025"). When another slideshow already has that title, it becomes the day range
   ("12–19 July 2025"), or "July 2025 · 2" for pictures of the same days. If pictures still come in, the
   name is brought up to date at the end, unless you have changed it. Rename it on the
   slideshow's screen. Each card in the library shows when the slideshow was
   created. The **⋯** button on a card renames, duplicates, saves as a file or deletes the slideshow
   without opening it. After a delete, **Undo** stays on screen until you use it, dismiss it, another
   message replaces it or you leave the library; then the slideshow is gone. If you close the tab while
   **Undo** still shows, the slideshow is kept.
   If some files could not be taken in (not a picture, unreadable, too large, not downloaded from
   Immich, or a video this device cannot take in), the slideshow's screen names them, at most five for each
   reason and then how many more, until you tap **OK** or reload Glissando. It also says when a video is longer
   than 5 minutes and plays only in part. Videos the step for choosing from Immich has already told you about,
   and duplicates, are not listed.
   If pictures were set aside because they are blurry or nearly the same as a sharper
   one, the slideshow's screen says how many. **Look at them** shows them, **+** takes one into the slideshow
   at its place by date, and **Take all in** takes them all; **Undo** puts them back. The **✕** drops them.
   The offer is also gone once you reload or close Glissando. Take in what you want within a day: after that,
   the pictures may be gone.
4. **Play.** Motion and transitions are chosen for you — people stay in frame, scenery gets a slow
   sweep, a soft picture is zoomed in less, changes follow the beat.

Below Music, Mood and Look, the row **Picture length** says how long each picture stays. Tap it
to set that with a slider.

For a different feel, tap Mood beside Music and Look on the slideshow's screen (on a phone: Play first, then these three as one row of buttons with Picture length and More settings below them, then the pictures). The Mood button shows only a short phrase; its sheet says in one sentence what you will see: how long each picture stays, what happens between pictures and whether the changes land on the beat. **Calm** shows each
picture longer, with soft crossfades and gentle motion; **Lively** changes pictures quickly with
mixed transitions and stronger motion. Both fit the picture changes to the song's beat,
so a slow and a fast song pace the same mood differently. A new slideshow starts on Calm; choose
**No mood**, or set the picture length or "Fill the music" in the Mood sheet,
to use your own settings. The music editor shows the picture length too; tapping it opens the Mood sheet
there, with or without music. Offline, with none of the sample songs on this device, the music editor says that
Glissando's songs need a connection the first time they are used. A picture with a chosen picture length, transition or motion keeps it under any mood, and
changing a single setting while a mood is on turns the mood off, keeping its values as a start.

Below the mood tiles in that sheet, **Picture length** shows how long each picture stays right now and a slider from
2 to 15 seconds. While you drag, the sheet shows the new length, the sentence and the length of the
whole slideshow (the same as beside Play); letting go stores it. With music you can also pick
"About … each" or **Fill the music**, and one line says how music and pictures meet. When the
music is shorter than the pictures, it says so, and **Repeat the music** lets the music play again
until the slideshow ends, with "Undo". Moving the slider or choosing "Fill the music" while a mood
is on switches the mood off and keeps its transitions and motion, with "Undo".

The Mood sheet also has **Transitions and motion**, the one place to set the slideshow's
transition. It is a fold showing what is in force: open it to tap
the change between pictures (the eight transitions) or the motion (Automatic, Gentle, Strong or
None). A tap stores at once. While a mood is on, it switches the mood off and keeps everything else
as the mood had it, with "Undo". **Back to automatic** sets crossfade and automatic motion, leaves
the picture length alone, and can be undone too.

Turn on **Follow the music's energy** in the Mood sheet, with or without a mood, and the pictures
stay longer where the music is quiet and change quicker where it is loud; when the music picks up, the
next picture cuts in on the beat. The slideshow stays as long as before, and pictures with a chosen
picture length keep it.

The length beside Play and on the slideshow's card is the length the slideshow really plays, with the
picture changes fitted to the beat. Until the music's beat is found it reads "ca." (for example
"ca. 1:38") and then settles on the final length by itself.

Tap Look on the slideshow's screen to give it a look — Warm, Cool, Vivid, Film, Black & white or
Faded — if you want one. It colours every picture and video, in the video and web page you share
too; the title and closing slides and the captions stay as they are.

<p align="center">
  <img src="images/add-pictures.png" alt="Adding pictures to a slideshow" width="760">
</p>

While pictures are still coming in, you don't have to wait: view, remove or drag the ones already
there to set your own order — new ones join by capture date until you do — and keep adding more
(another folder, or more from Immich) while it runs.

Adding pictures later skips the ones already in the slideshow (you can add them anyway). Drag
pictures to reorder (on a phone, hold a picture until it lifts, then drag; the page scrolls along near the
screen edge), or tap Shuffle for a random order (Undo in the message that follows
brings the old one back), and **Sort by date** (shown once the order is your own) puts every picture back in the order it was taken (Undo likewise); select a picture to view it full screen or open its editor to change
its motion (on a phone it shows the picture with its frames or the preview, one at a time:
switch with **Frame | Play**). The bar that appears labels every action: **Earlier**, **Later**, **View**, **Edit**,
**Play from here** (one picture selected), **Insert chapter before**, **Move to …** and **Remove**; on a phone they form a second row, with
**Chapter** and **Move** as the short labels. **Move to …** goes to the start, the end, or before
a picture by its number — handy when dragging is too far. **Play from here** also sits in the full-screen view and the picture editor; the show starts at that picture (music fades in) and you can still go back.

In a picture's editor, **Timing** holds the picture length (a slider from 2 to 15 seconds; it
shows its value while you drag) and the transition into the next picture; **Back to automatic**
there resets both at once, and Undo in the message that follows brings them back. Clearing the
caption shows **Caption cleared** with Undo. **Look again**, for the picture's focus, sits at
the end of the motion section.

**Trip chapters**: a slideshow of several days in different places gets a chapter slide between
them automatically, naming the place and the dates. Tap a chapter tile in the picture strip to
rename it, hide it, or reset it to its automatic text; select a picture and tap **Insert chapter before**
to add one of your own, or delete it again from its sheet. Deleting a chapter, resetting its
text, removing a title or closing slide and resetting a clip each show a message with Undo. The
**Trip chapters** switch in the slideshow's side panel, under **More settings**, turns automatic
chapters on or off for the whole slideshow; chapters you added stay either way.

## Play

| Key / gesture | Does             |
| ------------- | ---------------- |
| Space / tap   | Play, pause      |
| ← →           | Previous, next   |
| Esc           | Close the player |

## Keep and share

All of it is behind the **Share** button next to the slideshow's title. It opens a list in
groups; choose a row and its sheet opens, with **Back** (or Esc) to the list and ✕ to close
(the TV row has no **Back**: it replaces the list).

**Send to someone**

- **Send a link** needs a self-hosted Glissando ([self-hosting](self-hosting.md)): the other person
  taps the link and watches in the browser, with nothing to install. The link stays up to date
  until you turn it off (the row then reads **Link is on**). Choosing the row makes the link at
  once; **Send …** hands it to your phone's share menu (where there is none, **Copy** it).
  The songs go out without the tags in their files, such as title, cover or a buyer's name.
  **See what they see** opens it as they will, **QR code** shows it to scan. It has no end date;
  **Change** gives it one (1, 7 or 30 days). After that it shows "This link has expired" and your
  row reads **Link expired**: choose a new end date under **Change**, or turn the link off.
- **A link to a slideshow on this device** puts a copy of it on your own Glissando server first;
  the sheet says so, with the copy's size, and sends nothing until you choose **Make the link**.
  The copy holds the pictures at up to 1920 × 1080 and the music, never the video clips (the
  sheet says how many it leaves out), and no trip chapters; its pictures change at even times, not
  on the beat. A slideshow of video clips only gets no link. A meter shows
  the upload, and **Cancel** stops it; the next try reuses what was already sent. Your pictures
  on this device stay as they are. The link then shows the slideshow as it was when you made it
  (the sheet gives the date): your later edits reach it only with **Update the link**, which
  keeps the address; if that fails, the link stays as it was. Turning the link off, or deleting
  the slideshow, deletes the copy from the server.
- **Find such a link again**: Settings → **Links** lists every link to a slideshow on a device, whoever
  made it and from whichever browser, with its first picture, the day it was last opened and how long
  it works. **Copy link** copies it (missing where Glissando is open over plain `http://`), **Turn off
  link** ends it for good and deletes the copy from the server; the slideshow on the device stays.
  Expired links stand below the others with the day they are removed. Everyone who can sign in to your
  Glissando sees this list. To change an end date, open the slideshow's own link sheet. Links to
  slideshows on the server are not in the list; you find those under the slideshow's **Share**.
- **Send a video**: an MP4 you can send with a messenger or put on a TV stick. Making it takes about as long as the slideshow, and Glissando has to stay in front meanwhile; if making the video paused because Glissando was in the background, the sheet says so when you come back, nothing is lost, and it carries on. Where the browser cannot make AAC sound (some Chromium builds), the row says the video won't play on iPhone, iPad or Apple TV; create it in Safari for those.

**Watch together** (server slideshows on a self-hosted Glissando)

- **Show on a TV**: your phone becomes the remote of a TV you open `/tv` on. Type the four letters
  the TV shows; it connects by itself after the fourth. The **On TV** button on the slideshow's
  cover, beside **Play**, opens the same sheet. After several wrong codes the sheet asks
  you to wait a few minutes. Once connected, one button shows this slideshow on the TV; **Pick
  another slideshow** lists the others. The remote then opens inside Glissando: play and pause, the
  picture before or after, the position, the music's volume and **Start over**. **Back** returns to the
  slideshow while the TV plays on; there, the button reads **On TV · running** and the **Show on a TV**
  row **Showing on TV** with its code, and both open the remote again, no code needed, also after you
  reload the page (closing the tab forgets it). On another slideshow, **On TV** offers to show that
  one on the same TV. To connect another TV, disconnect first. **Disconnect** brings the TV back to
  its code.
- Without a connection to your Glissando server (your device is offline, or the server doesn't
  answer), **On TV** and the **Send a link** and **Show on a TV** rows are dimmed, for a slideshow
  on this device too. The rows say why, and pressing **On TV** does; they come back by themselves. Video, web page and file work as usual.

**Keep or move**

- **Save the whole slideshow**: **Save file** moves a slideshow with its pictures, music and settings to another
  device; import it there. Glissando checks a file whole, every picture and song included, before
  it keeps anything of it, and refuses a file that is damaged or not what it claims to be. The
  file is a ZIP: rename it to `.zip` to look inside. A copy you unpacked, edited and zipped again
  (the folder itself or its contents) still opens; missing thumbnails are made again, also where you deleted a picture's `thumbnail`
  line from `glissando.json`. Inside, `README.txt` says what each entry is, and
  `glissando.schema.json` describes `glissando.json` as a JSON Schema. To watch it without
  Glissando, unpack the whole file and open `index.html` in a browser; Firefox plays at once,
  Chrome, Edge and Safari ask you to choose the unpacked folder first. It plays what
  `glissando.json` says, so your edits show.
- **Save as a web page**: one file that plays in a browser without Glissando.
- **Picture frame** needs a self-hosted Glissando ([self-hosting](self-hosting.md)): an Immich
  album played endlessly (the Picture frame card, or Settings).

## Good to know

- How big one video, or one file inside a `.glissando` file, may be depends on the device's
  memory: up to 1 GiB on a device with 8 GB or more, 512 MiB where the browser does not tell (Safari,
  Firefox), less on a small phone. A larger one is skipped or refused with a message naming the
  limit; nothing is saved.
- Keep the tab open while the pictures of a new slideshow come in. If it is closed or reloaded before
  all are in, the slideshow keeps those that made it and says how many did not: **Choose them again**
  lets you pick the files once more and skips the ones already there, **Leave it** keeps the slideshow
  as it is. Opened over plain `http://` from another device, Glissando cannot tell and shows no such
  message.
- When a new version of Glissando is ready, the line at the bottom of the start screen and the settings
  offer to reload. While an import, saving or copying a slideshow, or a selection in **Add media**
  is unfinished, they ask you to finish it first; the button comes back once it is done.
- After an update the library shows once, above your slideshows, what is new in that version, or in
  the versions you skipped. **Got it** or the Escape key closes it for good on this device;
  **See all** (**Read more** when there is just one thing) opens the full list. You find the list again in Settings → Version → **What's new**.
- The same slideshow open in two windows, tabs or devices: when one saves a change, an edit in the
  other, still showing the older version, is not saved. That one shows the latest version and says
  "Changed in another window or on another device. Showing the latest version."; make the edit again
  there.
- The path at the top (Library / your slideshow / …) is tappable: **Library** brings you home from
  any screen. A phone shows only where you are; the back arrow takes you up.
- If the music is a little shorter than the pictures, they shrink to fit it on their own. If it
  ends well before the pictures do, the music editor says so and offers **Repeat the music**; you
  can also add a song.
- Glissando looks for faces and other subjects in the background, so motion aims well; while it
  runs, the bar at the top of every screen and each card show how far it got. **Faces and subjects
  …** in a slideshow's ⋯ menu lets you look again at any picture,
  including one it couldn't look at the first time. A `.glissando` file brings what was found
  on the device that saved it, so opening one needs no new search.
- The phone's back gesture or the browser's back button asks before it drops pictures you have
  chosen but not yet used, the same as the Back arrow.
- Your pictures stay on your device. Nothing is uploaded unless you use a server you run yourself.
- Ask the browser to keep the data (Glissando requests it); clearing site data deletes slideshows
  stored on the device — save a `.glissando` file as a backup, or use Settings → Backup → "Save all slideshows":
  one ZIP with a file per slideshow on this device, built in memory, so very many large
  slideshows are better saved one at a time.
- If the browser won't let Glissando store data (some private windows, or site data blocked in
  its settings), Glissando can't start and says so under its logo; reload the page or allow this
  site to store data.
- Language and light/dark follow your device; both can be changed in Settings. Picture length,
  music and mood are not there: you set them in each slideshow, opened from the library.
  Immich, Links and the server quality settings appear in Settings only when Glissando runs with its own
  server (see the self-hosting guide).
