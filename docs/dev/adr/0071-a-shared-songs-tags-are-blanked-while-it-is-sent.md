# ADR-0071: A shared song's tags are blanked while it is sent

**Status:** accepted

## Context

A song's file may say who owns it, up to the buyer's name and account in an M4A bought at iTunes. A
share link or a TV must not hand that on, but the stored file is the household's own and keeps its
tags. Songs are read in ranges, and songs uploaded earlier are on the server already.

| Option                                    | What happens                                     | Cost                                                                                          |
| ----------------------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| Say that a recipient gets the file as is  | nothing to build                                 | a link opens more than the slideshow                                                          |
| A second copy, stripped at upload         | requests only read a file                        | twice the disk space, a row, backup and clean-up of its own, a pass over songs already stored |
| **Blank in place while sending** (chosen) | the tag's bytes are overwritten in what goes out | the service knows each format's layout and searches a song when it is first read              |

## Decision

The public song routes overwrite the bytes of a tag with what every player skips. The file keeps its
length and the audio its position, so sizes and ranges stay true. What is blanked in each format:
`docs/dev/share_link/THE_LINK.md`, Song tags.

## Consequences

- Every song already stored is covered, without a migration, and nothing more is stored.
- The first read of a song searches its file, an Ogg from beginning to end; what was found is
  remembered in memory within a limit, and searched for again after a restart.
- A new audio format needs its own rule here before a link may send it, else its tags go out.
