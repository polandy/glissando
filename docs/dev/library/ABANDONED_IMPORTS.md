# Abandoned imports and claims

Media no saved slideshow references (a cancelled or interrupted import) is deleted by
`deleteUnreferencedMedia`, run at startup and after each import ends. An import claims every media
id (a video's `mediaId` included) in `imports` (`claimMedia`) before writing the media, and its claim is released
(`releaseClaim`) when the slideshow is created or the import discarded; until then the clean-up —
in any tab — spares its media. An undoable removal claims its media the same way (above). Pictures the import set
aside get a claim of their own when their slideshow is created, taken before the clean-up that follows
(`SetAsideHandover`, `src/app/import/set-aside-handover.ts`), so its screen can still offer them
([ADDING_PICTURES.md](../app/slideshow-editing/ADDING_PICTURES.md), Pictures set aside). It is released
when the offer is dismissed, the slideshow is deleted, or all are taken in and stored and the undo is
over; a reload loses the list but not the record, which then lapses. A record older
than one day (`CLAIM_SPARED_FOR_MS`, from a tab that crashed) is dropped and its media deleted.
The clean-up reads the references and claims and deletes in one transaction, a deleted
picture's focus and a deleted track's beats included. Deleting a slideshow (`deleteSlideshow`) reads
the claims in its own transaction too and leaves media any claim holds, a stale one included, since it
takes no clock; the next clean-up deletes it once it is neither referenced nor freshly claimed. So an
Undo in another window still finds the media when a copy naming it is deleted meanwhile.

## An import that was cut off

An import that goes on behind its created slideshow ends with its tab. So that the slideshow can say
what is missing, the import keeps three more fields in its claim (`noteImport`, `IntakeClaim` in
`src/app/import/intake-claim.ts`): `slideshowId`, `expectedCount` (the chosen pictures and videos without
those skipped so far) and `arrivedCount` (those the slideshow holds, written after they joined it).
After "Stop" both counts are equal: the user ended it, so nothing is missing.

- **The lock**: before the claim names its slideshow, the import takes the Web Lock
  `glissando-import:<claim id>` (`src/app/import/claim-locks.ts`). It lets go of it after the claim is
  released; the browser does so when the tab goes. A claim that names a slideshow and whose lock is free
  therefore belongs to an import that was cut off.
- **At app start** (`src/app/wiring/start-clean-up.ts`), before the clean-up, which would drop a claim
  older than a day: each claim with a slideshow whose lock is free is read again under that lock, since
  its import may have ended meanwhile. Its counts go into the cut-off memory and the claim is released, so the
  clean-up deletes pictures that were stored but had not joined. A held lock is another tab's
  running import and is left alone; a claim without a slideshow lapses after a day.
- **The memory** (`src/app/import/cut-off-imports.ts`): `localStorage` key `glissando.cutOffImports`, a
  JSON map from slideshow id to `{ expected, arrived, startedAt }`. An import that misses nothing is not
  remembered. The entry goes when pictures are added to the slideshow with "Add media", on "Leave it", and
  when the slideshow is deleted. A broken value reads as empty. The notice:
  [ADDING_PICTURES.md](../app/slideshow-editing/ADDING_PICTURES.md), Pictures that did not make it in.
- **Without Web Locks**, as over plain HTTP on the LAN (no secure context), or when the lock is refused, the
  claim never names its slideshow. It is never taken for cut off nor released early, it lapses
  after a day, and no notice appears.

E2E-196 covers the way through.
