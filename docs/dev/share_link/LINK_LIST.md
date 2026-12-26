# The list of links to device slideshows

## The answer

`GET /api/library/link-copies` (`server/link-copy-routes.ts`) lets whoever is signed in find a link
again whose device or browser has forgotten it, and turn it off with
`DELETE /api/library/slideshows/{id}/share` ([HTTP_API.md](HTTP_API.md)). It answers 200 with
`Cache-Control: no-store`, also when there is no link:

```json
{
  "opensRecordedSince": "<date-time>",
  "linkCopies": [
    {
      "id": "<slideshow id>",
      "title": "Summer at the lake",
      "pictureCount": 48,
      "pictureBytes": 19500000,
      "firstPicture": "<sha256>",
      "share": {
        "token": "<token>",
        "createdAt": "<date-time>",
        "expiresAt": null,
        "lastOpenedAt": null,
        "removedAt": null
      }
    }
  ]
}
```

- It names every link copy that has a link, expired ones too, newest link first. A copy without a
  link (an upload in progress, or one the clean-up will take) and an ordinary slideshow are left
  out, and so is a copy whose stored document the service cannot read, which it logs.
- `pictureCount` counts the document's pictures, `pictureBytes` adds up its stored picture files
  without songs, and `firstPicture` is the first picture's hash for
  `GET /api/library/slideshows/{id}/pictures/{sha256}`, `null` without pictures.
- `lastOpenedAt` is the start of the UTC day the link was last opened ([HTTP_API.md](HTTP_API.md), Public), `null` when
  no opening was noted. `opensRecordedSince` is when this server began to note them, so for a link
  made earlier `null` means "not since then", not "never".
- `removedAt` is `expiresAt` plus 30 days (`EXPIRED_LINK_GRACE_MS`): the first daily clean-up after
  it deletes the copy, unless the link gets a new end. Every link with an end carries it, expired
  or not; it is `null` for a link that never expires.
- The answer holds tokens, so its body is never logged, and no path under `/api/share/` or `/s/`
  answers it.

## In the app

Settings → **Links** (`src/app/settings/LinksGroup.svelte`, between the Immich and Backup groups) opens
the list as a step of the Settings sheet (`src/app/link-list/LinksStep.svelte`). It is the only way in.
It names every link to a device slideshow, whoever made it: the sign-in in front of the server is the
proof, not this browser's memory. A server slideshow's link stays on its own link sheet, and so does
changing an end date.

- **The row in Settings** shows while the server library is on, and also while it is `offline`
  (server_library/IN_THE_APP.md), so losing the connection dims the row instead of taking it away.
  Without the server it is `aria-disabled`, dimmed, and says "Needs a connection to your Glissando
  server."; it returns by itself. Settings itself reads nothing for it.
- **The step** has a history entry of its own ([NAVIGATION.md](../app/NAVIGATION.md)). Back, Esc and the
  phone's back gesture return to Settings with the focus on the row; Close and a tap beside the sheet
  close both. Its head stays in view while the list scrolls.
- **Order**: links that are on, newest made first, then the group "Expired", newest first. The
  line above them counts all links and adds up their pictures' sizes.
- **A row** has the first picture, the title (one line), "48 pictures · 86 MB", the badge "On" or
  "Expired", and always three facts, so every row is equally tall unless a fact wraps: when it was made
  and "from this device" when this browser remembers the copy (`glissando.linkCopies`); "Last opened on
  …", "Not opened yet" or, for a link older than `opensRecordedSince`, "Not opened since …"; until when
  it works, or when it expired and when the copy is removed.
- **Copy link** puts the address on the clipboard and reads "Copied" for two seconds at the same size
  (`SteadyLabel`). It is missing for an expired link and where the browser has no clipboard (plain
  `http:`). At 320 px it takes a line of its own.
- **Turn off link** asks in a dialog that starts on Cancel. While the request runs the button reads
  "Turning off …" and nothing cancels it, since a sent request can't be taken back. Then the row
  fades out (at once under reduced motion), the summary follows, a toast says "Link turned off", this
  browser forgets the copy, and the focus goes to the next row's "Turn off link", else the previous
  row's, else the heading. A 404 counts as turned off: somebody else was faster.
- **Turning off fails**: the row stays and an error toast says "Link not turned off. It still works."
  Its Retry opens the dialog again, already working. If the list was left meanwhile, the toast has no
  Retry.
- **Reading**: nothing for 300 ms, then a skeleton of the summary and two rows. A failure shows an error
  notice with "Try again"; a list read before stays below it.
- **No links**: an icon, "Your links will show up here" and one line, without a button, since a link is
  made from a slideshow's Share.
- **Connection lost while open**: a notice says the list is as it was, "Turn off link" is
  `aria-disabled`, copying still works, and the list is read again once the server answers.
- **Toasts** show inside the Settings sheet, in front of its backdrop, so they can be read and pressed
  while it is open.

`LinkListSession` (`link-list-session.ts`) holds the state and gets its ports from
`browser-link-list.ts`; `HttpLinkListClient` (`src/server-library/http-link-list-client.ts`) reads the
answer above and refuses one of another shape, naming the field.

Cases: E2E-214 to E2E-216 (`e2e/link-list.spec.ts`), the browser tests beside the step and
`settings/SettingsSheet-links.browser.test.ts`.
