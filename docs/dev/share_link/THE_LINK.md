# The link

- `https://<host>/s/<token>`. The host is the origin the app is open at. The token is 16 random
  bytes as base64url without padding (22 characters, `SHARE_TOKEN_BYTES`), made by the
  service's injected random source.
- **One link per slideshow.** It is valid until it is turned off. Turning it off deletes the
  token, and sharing again makes a new one. Deleting the slideshow deletes its link.
- **Its end date can be changed**, to a later or an earlier one or to none, and the address stays
  the same. An expired link works again once it has a new end (HTTP_API.md, Private).
- **Live**: the recipient's page loads the slideshow as it is now whenever it starts (the page
  opens, Play, "Play again"), so edits show up there.
- The token is stored as it is, so every device of the household can show the link again.
  Only the private API, which sits behind the owner's sign-in, ever answers with it.
- **What a recipient gets**: the share document (below), the pictures by their position, and the
  songs by their position. Never Immich asset ids, music ids, file names, exact capture dates,
  the slideshow's id, the tags inside a song's file, or anything about other slideshows.

## Song tags

A song's file may say who owns it: a title, a comment, a cover, and in an M4A bought at iTunes the
buyer's name and account. The public song routes (`/api/share/{token}/songs/{n}` and a TV's
`show/songs/{n}`) send each song with its tags blank (`withoutSongTags`, `server/song-tags/`). The
stored file and the household's own playback keep them.

- **Blanked while it is sent, in place**: the bytes of a tag are overwritten with what every player
  skips, so the file keeps its length, the audio its position, and a `Range` means the same bytes. No
  second copy is stored, so songs uploaded at any time are covered (ADR-0071).
- **Searched once**: the service remembers what to blank for the songs read last (`rememberedEdits`,
  at most 16 MiB for the links and as much for the TVs), so a further range of a song reads only that
  range. A song whose Ogg comments alone are larger is searched at each request.
- **By format**, recognised from the first bytes, never from the `Content-Type`:

  | Format   | What is blanked                                                                                                               |
  | -------- | ----------------------------------------------------------------------------------------------------------------------------- |
  | MP3, AAC | nothing but the tags around the file                                                                                          |
  | MP4, M4A | every box that playing does not need (an allow-list, `KEPT_BOXES`): `udta`, `meta`, `uuid`, free space, the purchase's `pinf` |
  | FLAC     | every metadata block but the stream's description and seek table                                                              |
  | Ogg      | the comments of Vorbis, Opus and FLAC streams, pictures included; the page checksums are made anew                            |
  | WAV      | every chunk but `fmt `, `fact` and `data`                                                                                     |
  | WebM     | `Tags`, `Attachments`, `Chapters`, the title, file names, date and track names                                                |

- **Around a file of any format**: ID3v2 in front and behind, and behind it ID3v1 with its extended
  block (`TAG+`), APE and Lyrics3.
- **Its `ETag` differs** from the stored file's (`"<hash>-untagged"`), so a browser that kept the file
  with its tags fetches it again once its copy is a day old.
- **Not covered**: what is part of the media itself, such as an M4A's chapter or picture track, and a
  file in none of these formats, which loses only the tags around it.
