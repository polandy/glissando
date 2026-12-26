# ADR-0069: A new slideshow opens while its import runs

**Status:** accepted

## Context

An import reads one file at a time, so that memory stays bounded on phones, and checks for blurry
and similar pictures once all are stored. With many pictures or videos that takes minutes. The
slideshow's screen saves its whole record with every edit, so a second writer of that record can
lose its change to the next edit, or undo one.

| Option                                                                     | What happens                                               | Cost                                                                                       |
| -------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Wait for the whole import                                                  | one write, a final title, the set-aside pictures never in  | the user waits before the first look                                                       |
| Create at once, empty, and append                                          | no wait at all                                             | a slideshow without pictures: no title, no cover, nothing to play, left over by a bad file |
| **Create after the first picture, append through one write path** (chosen) | the slideshow plays, sorts and edits while the rest arrive | pictures can leave again at the end; the import ends with its tab                          |

## Decision

- A slideshow on this device can be created once one picture is stored. The import goes on at app
  level (`RunningImports`, `src/app/import/running-imports.ts`), across screens.
- The import changes the slideshow only through a read-modify-write on the stored record
  (`updateSlideshowWith`). It hands the same edit to the open screen, whose editor applies it to
  the version it shows (`SlideshowEditor.takeOver`), so the editor's next save contains it. A
  screen in another tab or window, which takes nothing over, is refused when it saves the version
  from before the import's edit (`StoredSlideshow.revision`, library/STORAGE_LAYOUT.md).
- The check, the title and the notices follow once the last picture is in, also after "Stop" and
  after a full storage. A picture the user moved or edited is never set aside, and a title the user
  gave stays: it is compared with the one the creation gave, which is kept in memory.
- One import runs at a time: "New slideshow" waits for it.

A slideshow on the Glissando server links its pictures instead of storing them, and is created
when all are linked.

## Consequences

- Pictures can leave the slideshow at the end of the import, when the check sets them aside. The
  set-aside notice on the slideshow's screen offers them.
- The import ends with its tab. The slideshow keeps the pictures that were in, without the check
  or the final title; the banner asks to keep the tab open. At the next start its screen says how many
  are missing and offers to choose them again (library/ABANDONED_IMPORTS.md, An import that was cut off).
- An open player keeps the pictures it opened with.
