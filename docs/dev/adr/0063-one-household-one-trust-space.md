# ADR-0063: One household, one trust space

**Status:** accepted

## Context

The server library, share links and TV sessions raised the question of whose slideshows a person
sees. The review (A4) asked whether the server should grow users; the owner decided (E2) that it
does not.

## Options

1. **Users and per-owner libraries in the server.** Fine-grained, but it needs sign-in,
   sessions, password or token handling, roles and a sharing model: a large attack surface for a
   single-household tool.
2. **One trust space, trust at the reverse proxy.** The deployment already requires a sign-in
   or VPN in front of the container (`docs/user/self-hosting.md`), so the server adds nothing.
3. **Option 2 now, with room for owners later.**

## Decision

Option 3.

- The server knows no users. Whoever passes the proxy sees and edits every slideshow, music file
  and share link. This is the lasting boundary, stated in the user docs.
- Share tokens and TV codes are secrets in URLs, so proxy access logs hold them. The server's
  own log redacts them (`redactShareTokens`, `redactTvSecrets`); the proxy's is the operator's.
- As insurance, schema version 2 (`server/sqlite-schema.ts`) adds a nullable `owner` column to
  `slideshows`, `music` and `share_links`, and the server logs the `Remote-User` header with
  every write. Nothing reads or writes the column yet.

## Consequences

- Real per-user ownership later needs a new decision and an ADR; the column and the log give
  the data to start from, existing rows stay owner-less.
- A household that does not trust all its members runs separate instances.
