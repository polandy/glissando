# Self-hosting Glissando with Immich

Glissando runs from any static web host and needs no server. To pick photos from your
[Immich](https://immich.app) server, run Glissando yourself, next to Immich. The installation from
the public website never shows Immich.

The self-hosted Glissando is a container image, `ghcr.io/polandy/glissando`. It holds the same
app as the public one, served by [Caddy](https://caddyserver.com), plus one route: `/immich/`
leads to your Immich server. With a data volume it also keeps slideshows on the server (step 3);
without one there is no application server behind it. The route passes on only
the few reads Glissando makes (albums, photos, faces) and adds your Immich API key on the way;
everything else is refused. The key stays inside the container: browsers never see it, and there
is no key to type into the app.

## In short

1. **Protect** the address (sign-in or VPN) and serve it over HTTPS.
2. **Create** an Immich API key with eight read permissions → `glissando-immich-api-key.txt`.
3. **Add** the `glissando` service to Immich's compose file, `docker compose up -d glissando`.
4. Optional: a **data volume** for slideshows on the server, a **share link**, a **TV**.

The details of each step follow.

## First: protect it

**Whoever can open your Glissando can browse the photo library the API key can read.** The
container itself has no sign-in. Before you make it reachable, put it behind one of:

- your reverse proxy's sign-in, for example Authelia or another forward auth, or basic auth;
- a network boundary: only your home network, or only Tailscale (or another VPN).

Serve it over **HTTPS** through your reverse proxy, like your other services. The container speaks
plain HTTP on port 8080 and leaves TLS to the proxy; installing Glissando as an app needs HTTPS.

### One household, one trust space

The Glissando server knows no users. Trust sits with your reverse proxy: **everyone who gets past
the sign-in sees and edits every slideshow, music file and share link** on the server, and can
delete them. There are no accounts, roles or per-person libraries; run one Glissando per
household or group that trusts each other.

Share links and TV codes live in URLs, so they appear in your proxy's access logs. Keep those
logs as private as the library. If your proxy sends a `Remote-User` header (Authelia does), the
server notes the name in its log on every write (`POST /api/library/slideshows by "alice"`), so you
can tell who changed what. Nothing else uses it. The server believes any `Remote-User` it receives, so the name is only
trustworthy when the container is reachable solely through your proxy, which sets or strips the
header.

## 1. Create an Immich API key

In Immich, open **Account Settings → API Keys → New API Key**, name it "Glissando" and give it
exactly these permissions, nothing more:

- `album.read`
- `asset.read`
- `asset.view`
- `asset.download`
- `face.read`
- `timeline.read` — "Jump to a month" in All pictures
- `person.read` — the People tab
- `folder.read` — the Folders tab

The last three are optional: a key without one of them works, only that tool is hidden, and
Settings names the missing permission. **An existing install** created its key with the first
five: edit the key in Immich and tick the three new ones, no restart needed.

Copy the key and save it in a file next to your Immich `docker-compose.yml`, for example
`glissando-immich-api-key.txt`. The container runs as user id 10001, so the file must be readable
by it (`chmod 644`, or `chown 10001` it).

The key belongs to one Immich user: everyone using this Glissando sees that user's albums and
photos, and the albums shared with that user.

## 2. Add the service to Immich's compose file

Add Glissando to the `docker-compose.yml` that runs Immich, so both share its Docker network and
Glissando reaches Immich directly.

**The container has no sign-in.** Whoever can reach its port sees the whole photo library of the
API key and every slideshow on the server. The example therefore publishes no port: your reverse
proxy, on the same Docker network, reaches it as `glissando:8080`.

```yaml
services:
  # … Immich's services …

  glissando:
    container_name: glissando
    image: ghcr.io/polandy/glissando:latest
    restart: always
    environment:
      IMMICH_URL: http://immich-server:2283
      IMMICH_API_KEY_FILE: /run/secrets/immich_api_key
    secrets:
      - immich_api_key
    healthcheck:
      test: ["CMD", "wget", "-q", "--spider", "http://127.0.0.1:8080/healthz"]
      interval: 30s

secrets:
  immich_api_key:
    file: ./glissando-immich-api-key.txt
```

Then `docker compose up -d glissando`, and point your reverse proxy at `glissando:8080`.

If your reverse proxy runs on the host, outside Docker, publish the port on loopback only:

```yaml
ports:
  - "127.0.0.1:8080:8080"
```

Never write `"8080:8080"`: that publishes the port on every interface of the host, past your
proxy's sign-in.

The healthcheck asks `/healthz`, which stays out of the container's log. With slideshows on
the server it answers 200 only while the library's database answers (503 otherwise); without
them it always answers 200. The image carries the same check as its own `HEALTHCHECK`.
Every response carries `X-Content-Type-Options: nosniff` and a Content-Security-Policy that
forbids framing the page and loads scripts, media and connections from the page's own origin
only (plus the sample music's host, `polandy.github.io`). Your proxy must be on a private
network (as Docker's is) and send `X-Forwarded-For`, so that the limits on TV sessions and
wrong TV codes apply per client, not to everyone behind the proxy. The proxy may replace the header
(as Traefik and Caddy do by default) or append to it (as nginx does with
`$proxy_add_x_forwarded_for`): Glissando takes the last address in it, the one your proxy wrote, so
a client cannot name its own. With a CDN or a second proxy in front of yours, that last address is
the CDN's or the second proxy's, and everyone behind it shares the limits, unless you set your proxy
to find the client's own address (nginx: `set_real_ip_from` and `real_ip_header`). Pin a version (`ghcr.io/polandy/glissando:0.1.0`) instead of `latest` if you update
deliberately.

### Settings

| Variable              | Meaning                                                                                  |
| --------------------- | ---------------------------------------------------------------------------------------- |
| `IMMICH_URL`          | Immich's address inside the Docker network, scheme, host and port only. Unset: no Immich |
| `IMMICH_API_KEY_FILE` | A file holding the API key (a Docker secret). Preferred                                  |
| `IMMICH_API_KEY`      | The API key itself, instead of a file                                                    |
| `GLISSANDO_DATA_DIR`  | Where slideshows on the server are kept, a mounted volume (step 3). Unset: none          |

The container refuses to start, and says why in its log, when `IMMICH_URL` is set without a key,
a key is set without `IMMICH_URL`, both key variables are set, the key file cannot be read,
`GLISSANDO_DATA_DIR` is set without `IMMICH_URL` or is not a directory the container can write, or
a variable starting with `IMMICH_` or `GLISSANDO_` is not one of the above (a typo).

## 3. Optional: slideshows on the server

With a data volume, Glissando also keeps slideshows on the server: every device at home can play
and edit them, and their photos stay in Immich, linked rather than copied. The volume stores the
slideshows themselves and their music: the slideshows in one SQLite database
(`library.sqlite`), the music files in its `music/` folder. The volume also holds a `pictures/`
folder for copies of a device slideshow's pictures that a link to it needs, at most 8 MiB a
picture and 2 GiB a slideshow, so plan disk space for them; this Glissando does not make such
copies yet. A copy goes when its link is turned off. Once a day, and when it starts, the server also
deletes copies that are over a day old and have no link, copies whose link expired more than
30 days ago (until then a new end date brings the link back), and picture files left by a broken
upload. It never deletes your other slideshows this way. A link to such a copy plays its pictures from this folder, not from Immich, at the same
addresses as any other link (step 4), so no rule of your proxy changes for it. Add a volume and `GLISSANDO_DATA_DIR` to the service from step 2:

```yaml
services:
  glissando:
    # … as in step 2 …
    environment:
      IMMICH_URL: http://immich-server:2283
      IMMICH_API_KEY_FILE: /run/secrets/immich_api_key
      GLISSANDO_DATA_DIR: /data
    volumes:
      - glissando-data:/data

volumes:
  glissando-data:
```

A named volume like this one is writable by the container from the start. If you mount a
directory of the host instead (`./glissando-data:/data`), make it writable for user id 10001
(`chown 10001 glissando-data`).

**Everyone who can open your Glissando can change and delete the slideshows on the server** — the
app asks before deleting, but there is no sign-in of its own; protect it as described above.
**Back up the volume** with your other backups, its `music/` and `pictures/` folders included: a
deleted or changed slideshow cannot be restored from Glissando. Glissando can make a backup while it runs: with `docker exec`, replace
`glissando` by your container's name and the file name by one that does not exist yet:

```sh
docker exec glissando node /usr/local/lib/glissando/glissando-library.mjs backup /data/backup-2026-01-01.sqlite
```

This writes two things without stopping the container: the file, a consistent copy of the database
(SQLite's `VACUUM INTO`), and beside it the folder `/data/backup-2026-01-01.sqlite.files/` with copies of
the `music/` and `pictures/` folders. Each backup takes as much space again as your music and
pictures do. It refuses to overwrite a file or folder; if it stops with an error, delete what it
wrote and run it again. Keep the file and its folder together, copy both to your other backups,
and delete old ones yourself.

To restore, stop the container, then before you start it again:

1. Put the backup file in the volume as `library.sqlite`, and remove a leftover
   `library.sqlite-wal` and `library.sqlite-shm`.
2. Replace the volume's `music/` and `pictures/` folders with the two from the backup's `.files`
   folder. The container's user (id 10001) must be able to write them.

Restore all three together: a song or picture whose file is missing does not play, and the server
deletes picture files that the database does not know.

An update keeps the slideshows on the server; an older
Glissando does not start on a database a newer one has changed, so restore the backup from
before the update if you go back.

Once the volume is set, the app shows the library in two sections, "On this device" and "On your
Glissando server". A new slideshow from Immich lives on the server: choose **New slideshow**, then "In Immich",
pick the pictures and tap "Add". Its screen opens at once; the pictures stay in Immich and are linked. If your
Glissando doesn't answer at that moment, the pictures stay selected and "Try again" makes it. Files and folders make a slideshow on this device. On a server slideshow's screen,
⋯ offers "Keep a copy on this device" for playing it offline; adding pictures from the device to
it makes such a copy too, with those pictures added, and leaves the server slideshow as it is; and a slideshow on the device can be
copied there with "Save on the server". Without a connection to your Glissando, its slideshows
show greyed out until it is back. A photo deleted in Immich shows as "No longer in Immich" and is
skipped when playing.

## 4. Optional: share a slideshow by link

A slideshow on the server can get a link that anyone can open in a browser to watch it, without
signing in: **Share** next to the slideshow's title, then "Send a link", which makes the link at once. Whoever has the link
sees that slideshow with its music and captions, and nothing else: not your Immich, not your
other slideshows, no file names or places, and no tags inside the music files (title, cover, a
buyer's name). Your edits show up behind the link, and it works until
you turn it off in the same sheet. There "Change" can give it an end date (1 day, 7 days or
30 days); by default it has none. Whoever opens it after that sees "This link has expired"; a new
end date brings the same link back. The sheet shows until when the link works. Turning it off
and sharing again makes a new link.

**A link to a slideshow on a device** works through a copy on your server, made only when the
user chooses "Make the link": its pictures as JPEGs of at most 1920 × 1080, its songs and its
document, on the data volume (`slideshows`, `pictures` and `music` as for any slideshow), but no
video clips. The copy is not listed among the server's slideshows, and it shows the slideshow as
it was sent until "Update the link" sends it again. It lives only as long as its link: turning
the link off deletes the copy and its picture files; the daily clean-up deletes a copy that has
had no link for a day since it was made, and one whose link expired more than 30 days ago. A
copy's pictures may take up to 2 GiB; past that, the app says "Your Glissando server has no room
for this copy".
If that device is lost or reset, the app no longer knows the link, but the server does: signed in,
open `/api/library/link-copies` on your Glissando to see every copy that has a link, with its `id`,
title and end date (`expiresAt`, `null` without one). A `DELETE` request to `/api/library/slideshows/<id>/share` turns that link
off and deletes the copy; the app has no button for it yet.

**Let the link past your sign-in.** Links live under two paths, `/s/` (the page) and
`/api/share/` (what the page loads); everything else stays behind your sign-in. With Authelia,
add one rule for your Glissando's domain above the rule that protects it:

```yaml
access_control:
  rules:
    - domain: glissando.example.org
      resources:
        - "^/s/[A-Za-z0-9_-]{22}$"
        - "^/api/share/[A-Za-z0-9_-]{22}(/[0-9]+/pictures/[0-9]+|/songs/[0-9]+)?$"
      policy: bypass
    # … the rule that protects glissando.example.org follows …
```

Your Traefik (or other proxy) configuration stays as it is: the forward auth still asks Authelia,
which now lets exactly these paths through. With another sign-in, exempt the same paths, as
exactly as it allows: a rule that only matches the prefixes also lets paths through that are
not a link's. Glissando answers 404 to any other path under `/s/` and `/api/share/`, and to one
that holds `%` or `..`.
Share from Glissando opened at its public address: a link made at a home address (plain `http:`,
a `.local` or `.lan` name, a private IP) only works at home, and the app says so.

**The link is the key.** Anyone who has it can watch until you turn it off. Glissando writes
`…` in place of the link's token in its own logs, but your proxy's access logs contain the full
paths, tokens included, unless you filter them there. The server notes the day (UTC) each link was
last opened, and nothing else about who opened it: no count, no address, no browser.

**For 4K on a TV**: server slideshows played in the app follow the setting "Quality of server
slideshows" on each device. On a 4K screen (at least 2160 pixels on its short edge, such as a
4K TV), "Automatic" plays 4K: Glissando downloads each original from Immich and makes it into a
4K picture on the device. That takes longer than a slide is shown, so before the slideshow
starts, Glissando prepares as many pictures as it needs to never stop on the way, and shows how
long that takes; "Start now" or "Play in 1440" skip the wait. Phones, tablets and laptops get 1440, which is sharp there. Nothing needs to change
in Immich for this.

Shared slideshows whose photos are in Immich always show Immich's preview of each photo, which is 1440 pixels on its short
edge by default: sharp on phones and laptops, soft on a 4K TV. For 4K there, in Immich, go to
Administration → Settings → Image Settings → Preview, set the resolution to 2160, and run
"Generate thumbnails → All" once. The previews then take roughly twice the space; server
slideshows played in 1440 use the sharper preview too.

## 5. Optional: show on a TV, controlled from the phone

Open `/tv` in the TV's browser: it shows a four-letter code and a QR code. On the phone, open a
server slideshow, tap "On TV" on its cover, scan or type the code, and tap the button that shows this
slideshow on the TV (or "Pick another slideshow"); the phone becomes the remote. A TV playing a share link offers the same remote behind "On a TV? Use your
phone as the remote"; a phone shows no such button, and held upright it says to turn it sideways
while the slideshow plays. The TV and the remote talk through your Glissando server, so both need to reach it.

**Let the TV and the remote past your sign-in**, as for share links. Choosing a slideshow
(`/api/library/tv/`) stays behind it. With Authelia, add these to the bypass rule above:

```yaml
- "^/tv$"
- "^/r/[A-Za-z0-9_-]{22}$"
- "^/api/tv/sessions$"
- "^/api/share/[A-Za-z0-9_-]{22}/tv$"
- "^/api/tv/[A-Za-z0-9_-]{22}/(events|state|show(/[0-9]+/pictures/[0-9]+|/songs/[0-9]+)?)$"
- "^/api/tv/remote/[A-Za-z0-9_-]{22}(/events|/command)?$"
```

The TV and the remote hold a connection open to the server; a proxy in front must not buffer it
(Traefik and Caddy don't). Whoever holds the TV's page or the remote's address can see and
control only that TV, until it is closed or "Disconnect" is pressed, and for 12 hours at most;
after that the TV shows a new code. Up to 100 TVs can wait or play at once, and a TV paired with
a remote that is open is never pushed out by a new one.

## Troubleshooting

Glissando shows the state of its Immich connection in one line: where you choose pictures
and in the settings. What each one means:

| Glissando says                                                | What to do                                                                                                                                                                         |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Not set up                                                    | `IMMICH_URL` is not set, or you opened the public Glissando instead of yours.                                                                                                      |
| The Glissando backend cannot reach the Immich server.         | Look at the container's log (`docker compose logs glissando`): it names the failed connection. Check that Immich runs, that `IMMICH_URL` is right and both share a Docker network. |
| Immich rejects the server's key.                              | The key is wrong or was deleted in Immich. Create a new one (step 1), replace the file, restart the container.                                                                     |
| The server's key lacks permissions: …                         | Edit the key in Immich and give it the first five permissions from step 1.                                                                                                         |
| Hidden, the server's key lacks: People (person.read) …        | Optional: tick the named permission on the key in Immich (step 1) and press Check again in Settings.                                                                               |
| Your sign-in has expired.                                     | Your reverse proxy's sign-in ran out. Reload the page and sign in again.                                                                                                           |
| Offline — Immich needs a connection to your Glissando server. | The device is offline. Photos you already added, and every slideshow, keep working.                                                                                                |

Photos you pick are downloaded and stored on your device like pictures from its own files, so
your slideshows play without Immich and without a connection.
