# The list of links to device slideshows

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
